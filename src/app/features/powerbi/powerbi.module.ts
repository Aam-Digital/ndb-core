import { NgModule } from "@angular/core";
import { PowerBiRefresh } from "./powerbi-refresh";

/**
 * Updating the data of Power BI dashboards from the admin area (needs the Power BI module of the backend).
 */
@NgModule({})
export class PowerBiModule {
  static databaseEntities = [PowerBiRefresh];
}
