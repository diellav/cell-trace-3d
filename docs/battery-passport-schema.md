# Battery passport data

The profile uses the Compellio convention of referencing the Root Profile TAR in its JSON-LD context. Passport instances reference the Battery Passport Profile TAR. The vocabulary URL under the reserved `.example` domain identifies demo terms. A standalone JSON-LD processor would need a loader that resolves the TAR URNs through the registry and extracts the referenced contexts. New unit registrations record a manufacturing year from 1990 through the current UTC year.

| Group | Demo contract |
| --- | --- |
| `battery` | Stable ID, serial number, manufacturer, model, validated manufacturing year, category and simulated-data flag |
| `technical_specifications` | Chemistry, voltage in V, capacity in Ah, energy in Wh, cell count, configuration and weight in kg |
| `components` | Stable ID and type per component, position for a cell group, and current status |
| `inspection_history` | Dated records with optional component ID, location type/label, public evidence notes/references, SoH percentage, pack voltage, cycle count and result |
| `defect_records` | Defect ID, inspection ID, optional component ID, location type/label, description, evidence, status and optional correction audit entry |
| `maintenance_history` | Dated service record linked to the defect and optional component/location |
| `lifecycle_events` | Dated lifecycle status entries |
| `sustainability` | Demo material information |
| `digital_assets` | Reserved list for model and document references when available |

Both versions have all nine groups. Version 1 starts in use, with ten parallel cell groups and a BMS. Version 2 adds two inspections and a repair for `MOD-02`, with links between the inspection, defect and service record. All measurements and service actions are simulated. The JSON-LD profile defines vocabulary mappings. The future Express API owns runtime validation of incoming edits.
