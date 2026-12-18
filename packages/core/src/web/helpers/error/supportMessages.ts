import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import en from '@core/app/lang/en';
import type { ILang } from '@core/interfaces/ILang';

import { formatServiceNotice } from './formatServiceNotice';
import { extractSupportCode } from './formatSupportMessage';

// Stable identities distinguish e.g. three dispatch outcomes with the same number.
// Only this catalogue can supply text for history or the clipboard. Never save rendered HTML.
export const catalog = (lang: ILang) => ({
  auth_error: lang.message.auth_error,
  auth_failure: lang.select_device.auth_failure,
  backend_connect_failed: lang.beambox.popup.backend_connect_failed,
  calibration_task_failed: lang.message.calibration_task_failed,
  camera_closed: `#844 ${lang.support.camera_check.closed}`,
  camera_connect: `#803 ${lang.support.camera_check.connect}`,
  camera_invalid: `#845 ${lang.support.camera_check.invalid}`,
  cannot_connect_1: lang.beambox.network_testing_panel.cannot_connect_1,
  cannot_connect_2: lang.beambox.network_testing_panel.cannot_connect_2,
  cannot_reach_internet: lang.update.cannot_reach_internet,
  cant_connect_to_device: lang.message.cant_connect_to_device,
  connection_fail: lang.flux_id_login.connection_fail,
  connectionTimeout: lang.message.connectionTimeout,
  device_not_found: lang.message.device_not_found.message,
  device_not_on_list: lang.beambox.network_testing_panel.device_not_on_list,
  disconnected: `#891 ${lang.message.disconnected}`,
  discovered: `#892 ${lang.message.disconnected}`,
  empty_ip: lang.beambox.network_testing_panel.empty_ip,
  error_pdf2svg_not_found: lang.beambox.popup.pdf2svg.error_pdf2svg_not_found,
  error_when_converting_pdf: lang.beambox.popup.pdf2svg.error_when_converting_pdf,
  fail_to_connect_with_camera: lang.topbar.alerts.fail_to_connect_with_camera,
  fail_to_start_network_test: lang.beambox.network_testing_panel.fail_to_start_network_test,
  fail_to_start_preview: lang.topbar.alerts.fail_to_start_preview,
  fail_to_transmit_image: lang.message.camera.fail_to_transmit_image,
  failed_to_calibrate_with_pictures: lang.calibration.failed_to_calibrate_with_pictures,
  failed_to_save_calibration_results: lang.calibration.failed_to_save_calibration_results,
  focus: `#921 ${lang.curve_engraving[921]}`,
  force_update_message: lang.update.firmware.force_update_message,
  HARDWARE_ERROR_AIR_ASSIST_ABNORMAL: lang.monitor.HARDWARE_ERROR_AIR_ASSIST_ABNORMAL,
  HARDWARE_ERROR_AIR_ASSIST_OUT_OF_RANGE: lang.monitor.HARDWARE_ERROR_AIR_ASSIST_OUT_OF_RANGE,
  HARDWARE_ERROR_BACK_OPENED: lang.monitor.HARDWARE_ERROR_BACK_OPENED,
  HARDWARE_ERROR_BOTTOM_OPENED: lang.monitor.HARDWARE_ERROR_BOTTOM_OPENED,
  HARDWARE_ERROR_CARTRIDGE_OVERHEAT: lang.monitor.HARDWARE_ERROR_CARTRIDGE_OVERHEAT,
  HARDWARE_ERROR_CARTRIDGE_POWERON_FAILED: lang.monitor.HARDWARE_ERROR_CARTRIDGE_POWERON_FAILED,
  HARDWARE_ERROR_COVER_NOT_CLOSED: lang.monitor.HARDWARE_ERROR_COVER_NOT_CLOSED,
  HARDWARE_ERROR_COVER_NOT_OPENED: lang.monitor.HARDWARE_ERROR_COVER_NOT_OPENED,
  HARDWARE_ERROR_DOOR_OPENED: lang.monitor.HARDWARE_ERROR_DOOR_OPENED,
  HARDWARE_ERROR_DRAWER_OPENED: lang.monitor.HARDWARE_ERROR_DRAWER_OPENED,
  HARDWARE_ERROR_FILTER_EXPIRED: lang.monitor.HARDWARE_ERROR_FILTER_EXPIRED,
  HARDWARE_ERROR_FIRE_DETECTED: lang.monitor.HARDWARE_ERROR_FIRE_DETECTED,
  HARDWARE_ERROR_HEADTYPE_MISMATCH: lang.monitor.HARDWARE_ERROR_HEADTYPE_MISMATCH,
  HARDWARE_ERROR_HEADTYPE_NONE: lang.monitor.HARDWARE_ERROR_HEADTYPE_NONE,
  HARDWARE_ERROR_HEADTYPE_UNKNOWN: lang.monitor.HARDWARE_ERROR_HEADTYPE_UNKNOWN,
  HARDWARE_ERROR_HOMING_APPROACH_FAILED: lang.monitor.HARDWARE_ERROR_HOMING_APPROACH_FAILED,
  HARDWARE_ERROR_HOMING_PULLOFF_FAILED: lang.monitor.HARDWARE_ERROR_HOMING_PULLOFF_FAILED,
  HARDWARE_ERROR_KEY_OFF: lang.monitor.HARDWARE_ERROR_KEY_OFF,
  HARDWARE_ERROR_LASER_TEMPERATURE_ABNORMAL: lang.monitor.HARDWARE_ERROR_LASER_TEMPERATURE_ABNORMAL,
  HARDWARE_ERROR_LASER_VOLTAGE_ABNORMAL: lang.monitor.HARDWARE_ERROR_LASER_VOLTAGE_ABNORMAL,
  HARDWARE_ERROR_LIMIT_SWITCH_TRIGGERED: lang.monitor.HARDWARE_ERROR_LIMIT_SWITCH_TRIGGERED,
  HARDWARE_ERROR_MAINBOARD_ERROR: lang.monitor.HARDWARE_ERROR_MAINBOARD_ERROR,
  HARDWARE_ERROR_MAINBOARD_NO_RESPONSE: lang.monitor.HARDWARE_ERROR_MAINBOARD_NO_RESPONSE,
  HARDWARE_ERROR_OVER_TEMPERATURE: lang.monitor.HARDWARE_ERROR_OVER_TEMPERATURE,
  HARDWARE_ERROR_PLATFORM_HOMING_FAILED: lang.monitor.HARDWARE_ERROR_PLATFORM_HOMING_FAILED,
  HARDWARE_ERROR_PRINTER_NO_RESPONSE: lang.monitor.HARDWARE_ERROR_PRINTER_NO_RESPONSE,
  HARDWARE_ERROR_PUMP_ERROR: lang.monitor.HARDWARE_ERROR_PUMP_ERROR,
  HARDWARE_ERROR_REMOTE_INTERLOCK_OPENED: lang.monitor.HARDWARE_ERROR_REMOTE_INTERLOCK_OPENED,
  HARDWARE_ERROR_ROTARY_NOT_DETECTED: lang.monitor.HARDWARE_ERROR_ROTARY_NOT_DETECTED,
  HARDWARE_ERROR_SUBSYSTEM_ERROR: lang.monitor.HARDWARE_ERROR_SUBSYSTEM_ERROR,
  import_file_contain_invalid_path: lang.beambox.popup.import_file_contain_invalid_path,
  invalid_ip: lang.beambox.network_testing_panel.invalid_ip,
  ip_startswith_169: lang.beambox.network_testing_panel.ip_startswith_169,
  MAINBOARD_OFFLINE: lang.monitor.MAINBOARD_OFFLINE,
  measure: `#922 ${lang.curve_engraving[922]}`,
  network_unhealthy: lang.beambox.network_testing_panel.network_unhealthy,
  no_device: lang.device_selection.no_device,
  no_device_web: lang.device_selection.no_device_web,
  no_picture_found: lang.calibration.no_picture_found,
  NO_RESPONSE: lang.monitor.NO_RESPONSE,
  open_bottom: `#814 ${lang.calibration.update_firmware_msg1} 2.5.1 ${lang.calibration.update_firmware_msg2} ${lang.beambox.popup.or_turn_off_borderless_mode}`,
  promark_disconnected: lang.message.promark_disconnected,
  sd_card: `#814 ${lang.update.firmware.firmware_too_old_update_by_sdcard}`,
  service_interrupted_missing: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'interrupted', 'missing')}`,
  service_interrupted_permission: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'interrupted', 'permission')}`,
  service_interrupted_repeated: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'interrupted', 'repeated')}`,
  service_interrupted_unknown: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'interrupted', 'unknown')}`,
  service_startup_missing: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'startup', 'missing')}`,
  service_startup_permission: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'startup', 'permission')}`,
  service_startup_repeated: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'startup', 'repeated')}`,
  service_startup_unknown: `#802 ${formatServiceNotice(lang.support.services, 'FLUXGhost', 'startup', 'unknown')}`,
  start_preview_timeout: lang.topbar.alerts.start_preview_timeout,
  start_rejected: lang.support.receipt.start_rejected,
  start_unknown: lang.support.receipt.start_unknown,
  SUBSYSTEM_ERROR: lang.monitor.SUBSYSTEM_ERROR,
  task_calculation_failed: lang.message.task_calculation_failed,
  task_open_failed: lang.message.task_open_failed,
  text: `#846 ${lang.beambox.object_panels.text_to_path.error_when_parsing_text}`,
  unable_to_connect: lang.select_device.unable_to_connect,
  unable_to_load_camera_parameters: lang.calibration.unable_to_load_camera_parameters,
  unable_to_start: lang.message.unable_to_start,
  unavailableWorkarea: lang.message.unavailableWorkarea,
  unknown_device: lang.message.unknown_device,
  unknown_error: lang.message.unknown_error,
  update_fail: lang.update.firmware.update_fail,
  upload_unconfirmed: lang.support.receipt.upload_unconfirmed,
  USER_OPERATION_CHANGE_TOOLHEAD_HEADTYPE_MISMATCH: lang.monitor.USER_OPERATION_CHANGE_TOOLHEAD_HEADTYPE_MISMATCH,
  USER_OPERATION_CHANGE_TOOLHEAD_HEADTYPE_NONE: lang.monitor.USER_OPERATION_CHANGE_TOOLHEAD_HEADTYPE_NONE,
  USER_OPERATION_CHANGE_TOOLHEAD_HEADTYPE_UNKNOWN: lang.monitor.USER_OPERATION_CHANGE_TOOLHEAD_HEADTYPE_UNKNOWN,
  ws_closed_unexpectedly: lang.message.camera.ws_closed_unexpectedly,
});

export type IssueKey = keyof ReturnType<typeof catalog>;
export interface Issue {
  code: number;
  key?: IssueKey;
}

const english = catalog(en);
const names = Object.keys(english) as IssueKey[];

export const isIssueKey = (key: unknown, code: number): key is IssueKey =>
  typeof key === 'string' && Object.hasOwn(english, key) && extractSupportCode(english[key as IssueKey])?.code === code;

const isMachineCause = (key?: IssueKey) => key?.startsWith('HARDWARE_ERROR_') || key?.startsWith('USER_OPERATION_');

export const identifyIssues = (value: string, lang: ILang): Issue[] => {
  const messages = lang === en ? english : catalog(lang);
  const parts = value.split(/\n\n(?=#\d{3}\s)/);
  const issues: Issue[] = [];

  for (const part of parts) {
    const result = extractSupportCode(part);

    if (!result) continue;

    const { code } = result;
    const key = names.find((id) => {
      const text = messages[id];

      return (
        text &&
        (part === text ||
          part.startsWith(text + '\n') ||
          part.startsWith(text + ' (') ||
          part.startsWith(text + ':')) &&
        isIssueKey(id, code)
      );
    });

    // Only accept subsequent numbers from known, translated firmware causes.
    if (issues.length && (!isMachineCause(key) || !isMachineCause(issues[0].key))) continue;

    issues.push({ code, key });
  }

  return issues;
};

export const describeIssue = ({ code, key }: Issue, lang: ILang, model?: WorkAreaModel) => {
  const messages = lang === en ? english : catalog(lang);
  const template = key && isIssueKey(key, code) ? messages[key] : undefined;
  let text = extractSupportCode(template)?.body ?? '';

  const advice = lang.recent_errors.advice;

  if (advice) {
    if (
      key === 'open_bottom' ||
      key === 'disconnected' ||
      key === 'discovered' ||
      key === 'camera_closed' ||
      key === 'camera_connect' ||
      key === 'camera_invalid'
    ) {
      text = advice[key];
    }

    if (key?.startsWith('service_')) text += ' ' + advice.service_check;

    // Only the live dialog may show raw filenames, diagnostics or updater output.
    if (!template && code === 809) text = advice.svg;

    if (!template && code === 815) text = advice.calibration;

    if (!template && code === 816) text = advice.analyze;

    if (!template && code === 829) text = advice.software_update_check;
  }

  if (code === 916 && !template && lang.recent_errors.guide_ui) text = lang.recent_errors.guide_ui.axis_home;

  if (model === 'fbm2' && code === 910 && lang.recent_errors.head_home) text = lang.recent_errors.head_home;

  // Split only known translations. Leave arbitrary live diagnostics alone.
  const clean = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();
  const [first] = clean.split(/\n|(?<=。)|(?<=\.)\s+/, 1);
  const title = first.replace(/[.。]$/, '');

  let body = clean.slice(first.length).trim();

  if (advice && template) {
    if (model === 'fpm1' && code === 803) body = advice.promark_camera;

    if (model === 'fbm1' && code === 905) body = advice.beamo_mainboard;

    if (model === 'fbm2' && code === 919) body = advice.bm2_printer;

    if ((model === 'fbb1b' || model === 'fbb1p') && code === 804) body += ' ' + advice.workspace_legacy;
  }

  return { body, template, title };
};
