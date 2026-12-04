// Driver for the public website: Firebase Firestore, loaded from Google's CDN
// only when js/firebase-config.js has a config.
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

export async function createFirestoreDriver(config) {
  if (!config) return null;
  const [{ initializeApp }, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(config);
  const db = fs.getFirestore(app);
  const scores = date => fs.collection(db, 'daily', date, 'scores');
  const recordRef = fs.doc(db, 'records', 'unlimited');
  return {
    async addScore(date, row) {
      await fs.addDoc(scores(date), {
        nickname: row.nickname, points: row.points, timeMs: row.timeMs, createdAt: fs.serverTimestamp(),
        ...(row.pid ? { pid: row.pid } : {}),
      });
    },
    async listScores(date) {
      const q = fs.query(scores(date), fs.orderBy('points', 'desc'), fs.limit(500));
      const snap = await fs.getDocs(q);
      return snap.docs.map(d => d.data());
    },
    async getRecord() {
      const snap = await fs.getDoc(recordRef);
      return snap.exists() ? snap.data() : null;
    },
    async putRecordIfHigher(row) {
      return fs.runTransaction(db, async tx => {
        const snap = await tx.get(recordRef);
        if (snap.exists() && Number(snap.data().points) >= row.points) return false;
        tx.set(recordRef, { nickname: row.nickname, points: row.points, createdAt: fs.serverTimestamp() });
        return true;
      });
    },
  };
}
