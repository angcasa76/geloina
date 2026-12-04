// In-memory driver (tests and local preview).
export function createMemoryDriver() {
  const days = new Map();
  let record = null;
  return {
    async addScore(date, row) {
      if (!days.has(date)) days.set(date, []);
      days.get(date).push({ ...row });
    },
    async listScores(date) { return (days.get(date) || []).map(r => ({ ...r })); },
    async getRecord() { return record && { ...record }; },
    async putRecordIfHigher(row) {
      if (record && record.points >= row.points) return false;
      record = { ...row };
      return true;
    },
  };
}
