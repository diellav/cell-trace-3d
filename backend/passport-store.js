export async function savePassportSnapshot(client, record, verification) {
  const data = record.data;
  const battery = data?.battery;
  if (!battery?.id || !Array.isArray(data.components) || !Array.isArray(data.inspection_history) ||
      !Array.isArray(data.defect_records) || !Array.isArray(data.maintenance_history)) {
    throw new Error('Registry passport is missing required CellTrace data groups.');
  }

  const profileTarId = data['@context'];
  const rawManufacturingYear = battery.manufacturingYear ?? battery.manufacturingDate?.slice(0, 4);
  const manufacturingYear = /^\d{4}$/u.test(String(rawManufacturingYear ?? '')) ? Number(rawManufacturingYear) : null;
  const update = await client.query(`
    UPDATE passports
    SET profile_tar_id = $2, passport_tar_id = $3, registry_version = $4,
        registry_checksum = $5, registration_status = 'registered',
        registry_payload = $6::jsonb, manufacturing_year = $7, updated_at = now()
    WHERE battery_id = $1 AND (registry_version IS NULL OR registry_version <= $4)
  `, [battery.id, profileTarId, record.id, record.version, verification.checksum, JSON.stringify(data), manufacturingYear]);
  if (!update.rowCount) return;

  await client.query(`
    INSERT INTO passport_versions (battery_id, version, checksum, payload)
    VALUES ($1, $2, $3, $4::jsonb)
    ON CONFLICT (battery_id, version) DO UPDATE
      SET checksum = EXCLUDED.checksum, payload = EXCLUDED.payload, observed_at = now()
  `, [battery.id, record.version, verification.checksum, JSON.stringify(data)]);

  for (const component of data.components) {
    await client.query(`
      INSERT INTO components (battery_id, component_id, component_type, status, position, cell_count, data)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      ON CONFLICT (battery_id, component_id) DO UPDATE SET
        component_type = EXCLUDED.component_type, status = EXCLUDED.status,
        position = EXCLUDED.position, cell_count = EXCLUDED.cell_count,
        data = EXCLUDED.data, updated_at = now()
    `, [battery.id, component.id, component.type, component.status, component.position ?? null,
      component.cellCount ?? null, JSON.stringify(component)]);
  }

  for (const inspection of data.inspection_history) {
    await client.query(`
      INSERT INTO inspections (battery_id, inspection_id, component_id, inspection_date,
        state_of_health_percent, measured_pack_voltage_v, cycle_count, result, data,
        location_type, location_label, evidence)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::jsonb)
      ON CONFLICT (battery_id, inspection_id) DO UPDATE SET
        component_id = EXCLUDED.component_id, inspection_date = EXCLUDED.inspection_date,
        state_of_health_percent = EXCLUDED.state_of_health_percent,
        measured_pack_voltage_v = EXCLUDED.measured_pack_voltage_v,
        cycle_count = EXCLUDED.cycle_count, result = EXCLUDED.result, data = EXCLUDED.data,
        location_type = EXCLUDED.location_type, location_label = EXCLUDED.location_label, evidence = EXCLUDED.evidence
    `, [battery.id, inspection.id, inspection.componentId, inspection.date,
      inspection.stateOfHealthPercent ?? null, inspection.measuredPackVoltageV ?? null,
      inspection.cycleCount ?? null, inspection.result, JSON.stringify(inspection), inspection.locationType ?? 'component',
      inspection.locationLabel ?? null, JSON.stringify(inspection.evidence ?? [])]);
  }

  for (const defect of data.defect_records) {
    await client.query(`
      INSERT INTO defects (battery_id, defect_id, inspection_id, component_id, description, status, data,
        location_type, location_label, evidence, correction_reason, corrected_by, corrected_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb, $11, $12, $13)
      ON CONFLICT (battery_id, defect_id) DO UPDATE SET
        inspection_id = EXCLUDED.inspection_id, component_id = EXCLUDED.component_id,
        description = EXCLUDED.description, status = EXCLUDED.status, data = EXCLUDED.data,
        location_type = EXCLUDED.location_type, location_label = EXCLUDED.location_label, evidence = EXCLUDED.evidence,
        correction_reason = EXCLUDED.correction_reason, corrected_by = EXCLUDED.corrected_by, corrected_at = EXCLUDED.corrected_at
    `, [battery.id, defect.id, defect.inspectionId, defect.componentId,
      defect.description, defect.status, JSON.stringify(defect), defect.locationType ?? 'component', defect.locationLabel ?? null,
      JSON.stringify(defect.evidence ?? []), defect.correction?.reason ?? null, defect.correction?.correctedBy ?? null,
      defect.correction?.date ?? null]);
  }

  for (const repair of data.maintenance_history) {
    const repairId = repair.id;
    await client.query(`
      INSERT INTO repairs (battery_id, repair_id, defect_id, component_id, repair_date,
        service_center, description, registry_version, data, location_type, location_label, evidence)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::jsonb)
      ON CONFLICT (battery_id, repair_id) DO UPDATE SET
        defect_id = EXCLUDED.defect_id, component_id = EXCLUDED.component_id,
        repair_date = EXCLUDED.repair_date, service_center = EXCLUDED.service_center,
        description = EXCLUDED.description, registry_version = EXCLUDED.registry_version,
        data = EXCLUDED.data, location_type = EXCLUDED.location_type,
        location_label = EXCLUDED.location_label, evidence = EXCLUDED.evidence
    `, [battery.id, repairId, repair.defectId, repair.componentId, repair.date,
      repair.serviceCenter, repair.description, record.version, JSON.stringify(repair), repair.locationType ?? 'component',
      repair.locationLabel ?? null, JSON.stringify(repair.evidence ?? [])]);
  }
}

export function passportResponse(row, verified) {
  const data = row.registry_payload;
  return {
    batteryId: row.battery_id,
    passportTarId: row.passport_tar_id,
    profileTarId: row.profile_tar_id,
    registryVersion: row.registry_version,
    registryChecksum: row.registry_checksum,
    registrationStatus: row.registration_status,
    verified: Boolean(verified),
    data,
  };
}
