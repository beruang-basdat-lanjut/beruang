// Runs once on first start of an empty Mongo volume (docker-entrypoint-initdb.d).
// Schema follows AGENTS.md §6. Keep it in sync with the report.

const dbName = process.env.MONGO_INITDB_DATABASE || "beruang";
const d = db.getSiblingDB(dbName);

function createTimeSeries(name) {
  if (!d.getCollectionNames().includes(name)) {
    d.createCollection(name, {
      timeseries: { timeField: "timestamp", metaField: "metadata", granularity: "hours" },
    });
  }
  d[name].createIndex({ "metadata.symbol": 1, timestamp: 1 });
}

createTimeSeries("prices_daily");
createTimeSeries("benchmarks_daily");
createTimeSeries("fx_daily");

d.instruments.createIndex({ symbol: 1 }, { unique: true });
d.instruments.createIndex({ asset_class: 1 });
d.instruments.createIndex({ sector: 1 });

d.index_constituents.createIndex({ index: 1, effective_from: 1 }, { unique: true });
d.market_summary.createIndex({ date: 1 }, { unique: true });

d.simulations.createIndex({ created_at: 1 });
d.simulations.createIndex({ params_hash: 1 }, { unique: true });

d.pipeline_runs.createIndex({ started_at: -1 });
d.pipeline_runs.createIndex({ dag_id: 1, logical_date: 1 });

print(`[init] schema ready in database '${dbName}'`);
