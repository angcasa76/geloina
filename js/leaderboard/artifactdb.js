// Driver for the Claude-hosted copy: the artifact's own database.
// Resolves to null when the db capability is unavailable (signed out, not granted).
export async function createArtifactDbDriver(timeoutMs = 10000) {
  const claude = globalThis.claude;
  if (!claude || typeof claude.use !== 'function') return null;
  const db = await Promise.race([
    claude.use('db').catch(() => null),
    new Promise(r => setTimeout(() => r(null), timeoutMs)),
  ]);
  if (!db) return null;
  const scores = date => db.collection(`daily/${date}/scores`);
  const recordRef = db.doc('records/unlimited');
  return {
    async addScore(date, row) { await scores(date).add(row); },
    async listScores(date) {
      const snap = await scores(date).orderBy('points', 'desc').limit(500).get();
      return snap.docs.map(d => d.data());
    },
    async getRecord() {
      const snap = await recordRef.get();
      return snap.exists ? snap.data() : null;
    },
    async putRecordIfHigher(row) {
      const snap = await recordRef.get();
      if (snap.exists && Number(snap.data().points) >= row.points) return false;
      await recordRef.set(row);
      return true;
    },
  };
}
