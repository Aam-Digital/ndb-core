import { Injectable, LOCALE_ID, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import {
  catchError,
  concatMap,
  concatWith,
  map,
  switchMap,
} from "rxjs/operators";
import { forkJoin, Observable, of, throwError } from "rxjs";
import { UserAdminApiError, UserAdminService } from "./user-admin.service";
import { KeycloakUserDto } from "./keycloak-user-dto";
import { Logging } from "../../logging/logging.service";
import { Role, UserAccount } from "./user-account";
import { environment } from "../../../../environments/environment";
import { SessionType } from "../../session/session-type";

/**
 * Admin functionalities to manage users in Keycloak server.
 *
 * Requires Keycloak Server with:
 * - Client "app" > Client Scopes > "app-dedicated" > Mappers: "client roles" (to add `"realm-management": { "roles": [] }`) to token
 * - User > Role:
 *     - "(realm-management) manage-users"
 *     - "(realm-management) view-realm" (to access roles)
 *     - ... these can be added as "Associated Roles" to the "account_manager" role so that they do not have to be assigned individually
 * - Realm role "aam-all-roles" with every role of the app as a child, mapped into the token of client "app"
 *   (ndb-setup creates both); a role created here is added to it
 */
@Injectable({ providedIn: "root" })
export class KeycloakAdminService extends UserAdminService {
  private http = inject(HttpClient);
  private baseLocale = inject(LOCALE_ID);

  /**
   * Has every role of the app as a child. Without Keycloak's deprecated "Full scope allowed" switch,
   * a token of the "app" client only carries the roles that are children of this one.
   */
  private static readonly APP_ROLES_COMPOSITE = "aam-all-roles";

  // Technical roles (from Keycloak or the server setup) that are not added to or removed from users.
  private static readonly KEYCLOAK_DEFAULT_ROLES = [
    "default-roles",
    "offline_access",
    "uma_authorization",
    KeycloakAdminService.APP_ROLES_COMPOSITE,
  ];

  private readonly keycloakUrl: string;

  /**
   * Whether this instance runs without a real authentication server (demo and
   * preview deployments). Requests would go to the placeholder URL shipped in
   * `assets/keycloak.json`, which points at localhost - browsers then ask the
   * user for permission to access services on their device.
   */
  private hasNoAuthServer(): boolean {
    return environment.session_type === SessionType.mock;
  }

  constructor() {
    super();

    // trim any trailing slashes from the userAdminApi URL
    environment.userAdminApi = environment.userAdminApi?.replace(/\/$/, "");

    this.keycloakUrl = `${environment.userAdminApi}/admin/realms/${environment.realm}`;

    // TODO: Keycloak somehow cannot configure CORS (Access-Control-Allow-Origin) headers for the "realm-management" client
    //   to test locally, run in insecure browser: e.g. `chromium --disable-web-security --user-data-dir=/tmp http://aam.localhost/user`
  }

  override createUser(
    userEntityId: string,
    email: string,
    roles: Role[],
  ): Observable<UserAccount> {
    if (!this.canManageAccounts()) {
      return throwError(() => new UserAdminApiError(403));
    }

    const newKeycloakUser = new KeycloakUserDto(email, userEntityId);

    return this.http.post(`${this.keycloakUrl}/users`, newKeycloakUser).pipe(
      concatMap(() => this.findUserBy({ username: newKeycloakUser.username })),
      concatMap((userAccount) => {
        return this.assignRoles(userAccount.id, roles).pipe(
          map((roles) => ({ ...userAccount, roles }) as UserAccount),
        );
      }),
      concatMap((userAccount) => {
        return this.sendEmail(userAccount.id, "VERIFY_EMAIL").pipe(
          map(() => userAccount),
          catchError((emailError) => {
            Logging.warn(
              "Failed to send verification email after account creation",
              emailError,
            );
            return of(userAccount);
          }),
        );
      }),
      catchError((originalError) =>
        throwError(() => {
          if (originalError?.status === 409) {
            return new UserAdminApiError(409);
          }
          return this.transformStandardError(originalError);
        }),
      ),
    );
  }

  override deleteUser(
    userEntityId: string,
  ): Observable<{ userDeleted: boolean }> {
    return this.getUser(userEntityId).pipe(
      switchMap((userAccount) => {
        if (!userAccount) {
          Logging.debug("User not found in Keycloak", { userEntityId });
          return of(undefined);
        }
        return this.http.delete(`${this.keycloakUrl}/users/${userAccount.id}`);
      }),
      switchMap(() => {
        return of({ userDeleted: true });
      }),
      catchError((err) => {
        Logging.warn("failed to delete user account", err);
        return of({ userDeleted: false });
      }),
    );
  }

  override updateUser(
    userAccountId: string,
    updatedUser: Partial<UserAccount>,
  ): Observable<{ userUpdated: boolean; error?: UserAdminApiError }> {
    if (!this.canManageAccounts()) {
      return throwError(() => new UserAdminApiError(403));
    }

    return this.getUserByAccountId(userAccountId).pipe(
      switchMap((userAccount) =>
        this.updateKeycloakUser(
          userAccount,
          KeycloakUserDto.fromUserAccount(updatedUser),
          updatedUser.roles,
        ),
      ),
      map(() => ({ userUpdated: true })),
      catchError((err) => {
        const error = this.transformStandardError(err);
        // the only report of this failure: callers just get `userUpdated: false`
        Logging.warn("Failed to update user on server", error);
        return of({
          userUpdated: false,
          error: error instanceof UserAdminApiError ? error : undefined,
        });
      }),
    );
  }

  private updateKeycloakUser(
    currentUser: KeycloakUserDto,
    updatedUser: Partial<KeycloakUserDto>,
    newRoles?: Role[],
  ) {
    const actions: Observable<any>[] = [];

    if (newRoles) {
      // delete existing roles and assign new ones
      actions.push(
        this.getRolesOfUser(currentUser.id).pipe(
          concatMap((currentRoles) =>
            this.deleteRoles(currentUser.id, currentRoles),
          ),
          concatMap(() => this.assignRoles(currentUser.id, newRoles)),
        ),
      );
    }

    if (updatedUser.email) {
      // send verification email if email changed
      updatedUser.requiredActions = ["VERIFY_EMAIL"];
      actions.push(this.sendEmail(currentUser.id, "VERIFY_EMAIL"));
    }

    // first update the user object, then run other actions
    const newUser: Record<string, unknown> = {
      ...currentUser,
      ...updatedUser, // make sure we don't lose unchanged properties
      // merge rather than let `updatedUser.attributes` replace the whole map,
      // which would drop every other Keycloak attribute the user has
      attributes: { ...currentUser.attributes, ...updatedUser.attributes },
    };
    Object.keys(newUser).forEach((key) => {
      if (newUser[key] === undefined) {
        delete newUser[key];
      }
    });

    return this.http
      .put(`${this.keycloakUrl}/users/${currentUser.id}`, newUser)
      .pipe(concatWith(...actions));
  }

  override resendInvitation(userAccountId: string): Observable<void> {
    if (!this.canManageAccounts()) {
      return throwError(() => new UserAdminApiError(403));
    }

    return this.sendEmail(userAccountId, "VERIFY_EMAIL").pipe(
      map(() => undefined),
      catchError((err) => throwError(() => this.transformStandardError(err))),
    );
  }

  override getUser(userEntityId: string): Observable<UserAccount> {
    if (!this.canManageAccounts()) {
      return throwError(() => new UserAdminApiError(403));
    }

    return this.findUserBy({
      q: `exact_username:${userEntityId}`,
    }).pipe(
      map(
        (keycloakUser) =>
          ({
            id: keycloakUser.id,
            email: keycloakUser.email,
            emailVerified: keycloakUser.emailVerified,
            enabled: keycloakUser.enabled,
            userEntityId: keycloakUser.attributes?.exact_username?.[0], // the ID is coming in as an array
          }) as UserAccount,
      ),
      switchMap((account) =>
        this.getRolesOfUser(account.id).pipe(
          map((roles) => ({ ...account, roles })),
        ),
      ),
      catchError((originalError) => {
        if (
          originalError instanceof UserAdminApiError &&
          originalError.status === 404
        ) {
          // user not found is a valid use case and not throwing an error
          return of(null);
        }
        return throwError(() => this.transformStandardError(originalError));
      }),
    );
  }

  getUserByAccountId(userAccountId: string) {
    return this.http.get<KeycloakUserDto>(
      `${this.keycloakUrl}/users/${userAccountId}`,
    );
  }

  /**
   * Looks for a single user that matches the criteria in params.
   * The user is only returned if only a single user is matching the criteria exactly.
   * If none or more than one user are matching throws a `NotFoundException`
   * @param params see {@link https://www.keycloak.org/docs-api/19.0.2/rest-api/index.html#_getusers}
   */
  private findUserBy(params: { [key in string]: string | boolean }) {
    params.exact = true;
    return this.findUsersBy(params).pipe(
      map((res) => {
        if (res.length !== 1) {
          throw new UserAdminApiError(404, `Could not find user`);
        } else {
          return res[0];
        }
      }),
    );
  }

  /**
   * Allows to find users by the given criteria.
   * The keys in the `params` object have to be valid Keycloak user properties.
   * Users where all values are matching are returned.
   * @param params
   */
  private findUsersBy(params: { [key in string]: string | boolean }) {
    return this.http.get<KeycloakUserDto[]>(`${this.keycloakUrl}/users`, {
      params,
    });
  }

  /**
   * Sends an email to the user with the given id, asking to perform the specified action.
   *
   * `client_id` is passed so that Keycloak's "Back to Application" link after completing
   * the action returns the user to the app (via the client's configured baseUrl) instead
   * of the Keycloak server itself. Without a client_id, Keycloak falls back to the account
   * console on the Keycloak server.
   * @param userAccountId
   * @param action e.g. "UPDATE_PASSWORD", "VERIFY_EMAIL"
   */
  private sendEmail(userAccountId: string, action: string) {
    return this.http.put(
      `${this.keycloakUrl}/users/${userAccountId}/execute-actions-email`,
      [action],
      {
        headers: {
          "Accept-Language": this.baseLocale,
        },
        params: {
          client_id: environment.clientId as string,
        },
      },
    );
  }

  getAllRoles(): Observable<Role[]> {
    if (this.hasNoAuthServer()) {
      return of([]);
    }

    return this.http
      .get<Role[]>(`${this.keycloakUrl}/roles`)
      .pipe(map((roles) => this.filterNonTechnicalRoles(roles)));
  }

  override createRole(
    role: Pick<Role, "name" | "description">,
  ): Observable<void> {
    return this.http
      .post(`${this.keycloakUrl}/roles`, {
        name: role.name,
        description: role.description,
      })
      .pipe(
        catchError((originalError) =>
          throwError(() => {
            if (originalError?.status === 409) {
              return new UserAdminApiError(
                409,
                $localize`:User API error:A role with this name already exists.`,
              );
            }
            return this.transformStandardError(originalError);
          }),
        ),
        switchMap(() => this.addToAppRoles(role.name)),
      );
  }

  private addToAppRoles(roleName: string): Observable<void> {
    const roleUrl = `${this.keycloakUrl}/roles/${encodeURIComponent(roleName)}`;
    return this.http.get<Role>(roleUrl).pipe(
      switchMap((created) =>
        this.http
          .post(
            `${this.keycloakUrl}/roles/${KeycloakAdminService.APP_ROLES_COMPOSITE}/composites`,
            [created],
          )
          .pipe(
            catchError((err) =>
              // a realm set up without it still puts every role into the token
              err?.status === 404 ? of(undefined) : throwError(() => err),
            ),
          ),
      ),
      map(() => undefined),
      // remove the role again, so that creating it can simply be retried
      catchError((err) =>
        this.http.delete(roleUrl).pipe(
          catchError(() => of(undefined)),
          switchMap(() => throwError(() => this.transformStandardError(err))),
        ),
      ),
    );
  }

  override updateRole(
    roleName: string,
    update: Pick<Role, "description">,
  ): Observable<void> {
    return this.http
      .put(`${this.keycloakUrl}/roles/${roleName}`, {
        name: roleName,
        description: update.description,
      })
      .pipe(
        map(() => undefined),
        catchError((err) => throwError(() => this.transformStandardError(err))),
      );
  }

  override deleteRole(roleName: string): Observable<void> {
    return this.http.delete(`${this.keycloakUrl}/roles/${roleName}`).pipe(
      map(() => undefined),
      catchError((err) => {
        // a role that no longer exists in the realm is treated as already deleted,
        // so config-only ("orphan") roles can still be cleaned up
        if (err?.status === 404) return of(undefined);
        return throwError(() => this.transformStandardError(err));
      }),
    );
  }

  /**
   * Fetches all users with their roles.
   */
  getAllUsers(): Observable<UserAccount[]> {
    if (!this.canManageAccounts()) {
      return throwError(() => new UserAdminApiError(403));
    }

    return this.findUsersBy({}).pipe(
      switchMap((users) => {
        if (users.length === 0) {
          return of([]);
        }

        // For each user, fetch their roles with individual error handling
        const usersWithRoles$ = users.map((user) =>
          this.getRolesOfUser(user.id).pipe(
            map((roles) => ({
              id: user.id,
              email: user.email,
              userEntityId: user.attributes?.exact_username?.[0],
              enabled: user.enabled,
              emailVerified: user.emailVerified,
              roles,
            })),
            catchError((error) => {
              // Log the error but don't fail the entire operation
              Logging.warn("Failed to fetch roles for user", error, {
                userId: user.id,
              });
              // Return user without roles
              return of({
                id: user.id,
                email: user.email,
                userEntityId: user.attributes?.exact_username?.[0],
                enabled: user.enabled,
                emailVerified: user.emailVerified,
                roles: [],
              } as UserAccount);
            }),
          ),
        );

        return forkJoin(usersWithRoles$);
      }),
    );
  }

  private filterNonTechnicalRoles(roles: Role[]) {
    return roles.filter(
      (role) =>
        !KeycloakAdminService.KEYCLOAK_DEFAULT_ROLES.includes(role.name),
    );
  }

  getRolesOfUser(userAccountId: string) {
    const url = `${this.keycloakUrl}/users/${userAccountId}/role-mappings/realm`;
    return this.http
      .get<Role[]>(url)
      .pipe(map((roles) => this.filterNonTechnicalRoles(roles)));
  }

  /**
   * Assigns a list of roles to a user.
   * @param userAccountId
   * @param roles should be objects equal to the ones provided by `getRoles()`
   */
  assignRoles(userAccountId: string, roles: any[]) {
    const appRoles = this.filterNonTechnicalRoles(roles);
    return this.http.post(
      `${this.keycloakUrl}/users/${userAccountId}/role-mappings/realm`,
      appRoles,
    );
  }

  /**
   * Delete a list of roles from a user.
   * @param userAccountId
   * @param roles should be objects equal to the ones provided by `getRoles()`
   */
  deleteRoles(userAccountId: string, roles: any[]) {
    const appRoles = this.filterNonTechnicalRoles(roles);
    return this.http.delete(
      `${this.keycloakUrl}/users/${userAccountId}/role-mappings/realm`,
      { body: appRoles },
    );
  }

  /**
   * Map common API errors to well-defined UserAdminApiErrors
   * @param originalError
   * @private
   */
  private transformStandardError(originalError: any) {
    if (originalError?.name !== "HttpErrorResponse") {
      return originalError;
    }
    if (originalError.status === 0) {
      return new UserAdminApiError(
        500,
        $localize`:User API error:Could not connect to the server. Please check your network connection, try again later or reach out to your technical support team.`,
        // a request without response: a connectivity failure
        originalError,
      );
    }
    if (originalError.status === 403) {
      // the admin's own Keycloak account lacks this permission (instance configuration)
      return new UserAdminApiError(403, undefined, originalError);
    }
    return originalError;
  }
}
