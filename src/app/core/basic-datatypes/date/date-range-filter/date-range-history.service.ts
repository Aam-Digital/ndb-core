import { inject, Injectable } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { SessionSubject } from "app/core/session/auth/session-info";
import { LOCAL_STORAGE_TOKEN } from "#src/app/utils/di-tokens";
import {
  loadRecentDateRanges,
  RecentDateRange,
  rememberDateRange,
} from "./recent-date-ranges";

/**
 * Remembers complete custom date filters for the authenticated account
 * in this browser. A linked profile entity is not required.
 */
@Injectable({ providedIn: "root" })
export class DateRangeHistoryService {
  private readonly storage = inject(LOCAL_STORAGE_TOKEN);
  private readonly sessionInfo = inject(SessionSubject, { optional: true });
  private readonly session = this.sessionInfo
    ? toSignal(this.sessionInfo, { requireSync: true })
    : undefined;

  getRecentRanges(): RecentDateRange[] {
    return loadRecentDateRanges(this.storage, this.session?.()?.id);
  }

  remember(values: string[]): void {
    rememberDateRange(this.storage, this.sessionInfo?.value?.id, values);
  }
}
