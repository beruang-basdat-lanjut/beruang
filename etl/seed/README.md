# Seed data

`instruments.csv` is the master list loaded into the `instruments` collection. It is data, not
code: add or remove assets here, never in frontend/backend code.

- `kind`: `asset` (selectable in the simulator), `benchmark` (comparison only), `fx` (conversion rate).
- Stocks are the IDX30 members used as the **initial development universe** (AGENTS.md section 2).
  TODO(verify): check the list against the latest IDX30 announcement from IDX.
- `sector` uses IDX-IC sector names in Indonesian (shown in the UI).
