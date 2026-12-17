import { ComponentTuple } from "#src/app/dynamic-components";

export const attendanceComponents: ComponentTuple[] = [
  [
    "AttendanceAdditionalConfig",
    () =>
      import("./attendance-additional-config/attendance-additional-config.component").then(
        (c) => c.AttendanceAdditionalConfigComponent,
      ),
  ],
  [
    "AttendanceManager",
    () =>
      import("./add-day-attendance/attendance-manager/attendance-manager.component").then(
        (c) => c.AttendanceManagerComponent,
      ),
  ],
  [
    "AddDayAttendance",
    () =>
      import("./add-day-attendance/roll-call-setup/roll-call-setup.component").then(
        (c) => c.RollCallSetupComponent,
      ),
  ],
  [
    "RollCall",
    () =>
      import("./add-day-attendance/roll-call/roll-call.component").then(
        (c) => c.RollCallComponent,
      ),
  ],
  [
    "GroupedChildAttendance",
    () =>
      import("./analysis/grouped-child-attendance/grouped-child-attendance.component").then(
        (c) => c.GroupedChildAttendanceComponent,
      ),
  ],
  [
    "ActivityAttendanceSection",
    () =>
      import("./analysis/activity-attendance-section/activity-attendance-section.component").then(
        (c) => c.ActivityAttendanceSectionComponent,
      ),
  ],
  [
    "AttendanceWeekDashboard",
    () =>
      import("./attendance-week-dashboard/attendance-week-dashboard.component").then(
        (c) => c.AttendanceWeekDashboardComponent,
      ),
  ],
  [
    "EditLegacyAttendance",
    () =>
      import("./deprecated/edit-legacy-attendance.component").then(
        (c) => c.EditLegacyAttendanceComponent,
      ),
  ],
  [
    "EditAttendance",
    () =>
      import("./edit-attendance/edit-attendance.component").then(
        (c) => c.EditAttendanceComponent,
      ),
  ],
  [
    "DisplayAttendance",
    () =>
      import("./display-attendance/display-attendance.component").then(
        (c) => c.DisplayAttendanceComponent,
      ),
  ],
  [
    "AttendanceWeekDashboardSettings",
    () =>
      import("./attendance-week-dashboard/attendance-week-dashboard-settings.component/attendance-week-dashboard-settings.component").then(
        (c) => c.AttendanceWeekDashboardSettingsComponent,
      ),
  ],
];
