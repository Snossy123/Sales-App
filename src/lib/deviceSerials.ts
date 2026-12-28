export interface DeviceSerialFields {
  serial_number?: string | null
  physical_serial?: string | null
}

export interface DeviceSerialDisplay {
  primary: string
  current: string
  changed: boolean
  label: string
}

export function describeDeviceSerials(device: DeviceSerialFields): DeviceSerialDisplay {
  const current = device.serial_number?.trim() ?? ''
  const physical = device.physical_serial?.trim() ?? ''
  const primary = physical || current
  const changed = Boolean(physical && current && physical !== current)

  if (changed) {
    return {
      primary,
      current,
      changed: true,
      label: `السيريال الأساسية: ${primary} — تم تغييرها إلى: ${current}`,
    }
  }

  return {
    primary,
    current,
    changed: false,
    label: `السيريال الأساسية: ${primary || 'غير مسجل'}`,
  }
}

const TEMP_STOCK_IMEI_PATTERN = /^356\d{14}$/

export interface InventoryUnitSerialDisplay {
  value: string
  isTemporary: boolean
  isFallbackImei: boolean
  label: string | null
  title: string | null
}

export function isTemporaryStockImei(value?: string | null): boolean {
  return TEMP_STOCK_IMEI_PATTERN.test(value?.trim() ?? '')
}

export function resolveInventoryUnitSerial(unit: {
  serial_number?: string | null
  physical_serial?: string | null
  imei?: string | null
}): InventoryUnitSerialDisplay {
  const realSerial = unit.serial_number?.trim() || unit.physical_serial?.trim() || ''
  if (realSerial) {
    return {
      value: realSerial,
      isTemporary: false,
      isFallbackImei: false,
      label: null,
      title: null,
    }
  }

  const imei = unit.imei?.trim() || ''
  if (imei) {
    const isTemporary = isTemporaryStockImei(imei)
    return {
      value: imei,
      isTemporary,
      isFallbackImei: true,
      label: isTemporary ? 'معرّف مؤقت' : 'IMEI',
      title: isTemporary
        ? 'معرّف مخزون مؤقت يبدأ بـ 356 — يُستبدل بالسيريال الحقيقي عند البيع أو التعاقد'
        : 'لا يوجد سيريال مسجّل بعد — المعروض هو رقم IMEI المسجّل للوحدة',
    }
  }

  return {
    value: '—',
    isTemporary: false,
    isFallbackImei: false,
    label: null,
    title: null,
  }
}
