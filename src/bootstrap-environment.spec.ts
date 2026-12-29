import { environment } from "./environments/environment";
import { defaultRemoteLoggingEnvironment } from "./bootstrap-environment";

describe("defaultRemoteLoggingEnvironment", () => {
  const original = { ...environment };

  afterEach(() => {
    environment.appVersion = original.appVersion;
    environment.production = original.production;
  });

  it.each([
    ["pr-4882", true, "pull-request"],
    ["pr-4882", false, "pull-request"],
    ["3.50.0", true, "production"],
    ["3.50.0", false, "development"],
  ])(
    "version %s with production=%s reports as %s",
    (appVersion, production, expected) => {
      environment.appVersion = appVersion;
      environment.production = production;

      expect(defaultRemoteLoggingEnvironment()).toBe(expected);
    },
  );
});
