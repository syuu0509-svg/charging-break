(() => {
  const base = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const config = {
    apiKey: 'AIzaSyCzkrZ-NBXFtuSpQsnuGEBDOy8apDgNrHc',
    authDomain: 'charging-break.firebaseapp.com',
    projectId: 'charging-break',
    appId: '1:13921410689:web:2d43cae64ff8f7c7b9f780',
    databaseURL: 'https://charging-break-default-rtdb.asia-southeast1.firebasedatabase.app/'
  };
  let loading, roomRef = null, owner = false;
  let listeners = [], api = null;
  function load() {
    if (!loading) loading = Promise.all([
      import(base + 'firebase-app.js'),
      import(base + 'firebase-auth.js'),
      import(base + 'firebase-database.js')
    ]).then(([a, b, d]) => {
      const app = a.getApps().find(x => x.name === 'charging-break') ||
        a.initializeApp(config, 'charging-break');
      return { ...b, ...d, auth: b.getAuth(app), db: d.getDatabase(app) };
    }).catch(e => { loading = null; throw e; });
    return loading;
  }

  const cancel = document.createElement('button');
  cancel.className = 'full hidden';
  cancel.textContent = '接続をキャンセル';
  $('practice').before(cancel);
  cancel.onclick = () => home();
  const originalCleanup = cleanup;
  cleanup = function () {
    const r = roomRef, f = api, del = owner;
    for (const off of listeners) off();
    listeners = [];
    roomRef = null;
    owner = false;
    cancel.classList.add('hidden');
    originalCleanup();
    if (r && f && del) f.remove(r).catch(() => {});
  };

  online = async function (host) {
    const input = $('joinCode').value.trim();
    if (!host && !/^\d{6}$/.test(input)) {
      network('6桁のルーム番号を入力してください');
      return;
    }
    cleanup();
    const sid = session;
    const alive = () => sid === session;
    mode = 'online';
    me = host ? 0 : 1;
    state = null;
    $('room').textContent = '';
    $('copy').classList.add('hidden');
    $('host').disabled = $('join').disabled = true;
    cancel.classList.remove('hidden');
    network('Firebaseに接続中…');
    const error = e => {
      if (!alive()) return;
      const msg = e?.code || e?.message || String(e);
      cleanup();
      if (!$('battle').classList.contains('hidden')) {
        busy = true;
        render();
        $('again').disabled = true;
        wait('通信エラー：' + msg + '。タイトルへ戻ってください。');
      } else {
        $('host').disabled = $('join').disabled = false;
        $('room').textContent = '';
        $('copy').classList.add('hidden');
        network('接続できません：' + msg + '。番号を確認して再試行してください。');
      }
    };
    try {
      const f = await load();
      if (!alive()) return;
      api = f;
      await f.auth.authStateReady();
      const user = f.auth.currentUser || (await f.signInAnonymously(f.auth)).user;
      if (!alive()) return;
      const uid = user.uid;
      code = host ? String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000) : input;
      const r = f.ref(f.db, 'rooms/' + code);
      if (host) {
        await f.set(f.child(r, 'host'), uid);
        if (!alive()) { f.remove(r).catch(() => {}); return; }
        roomRef = r;
        owner = true;
      } else {
        await f.set(f.child(r, 'guest'), uid);
        if (!alive()) return;
        roomRef = r;
      }
      let started = false;
      function begin(opponent) {
        if (!alive() || started || !opponent || opponent === uid) return;
        started = true;
        let queue = Promise.resolve();
        conn = {
          open: true,
          send(d) {
            const message = f.push(f.child(r, 'messages/' + uid));
            f.set(message, JSON.stringify(d)).catch(error);
          },
          close() { this.open = false; }
        };
        cancel.classList.add('hidden');
        start();
        listeners.push(f.onChildAdded(f.child(r, 'messages/' + opponent), snap => {
          queue = queue.then(async () => {
            if (alive()) await receive(JSON.parse(snap.val()));
          }).catch(error);
        }, error));
      }
      if (host) {
        $('room').textContent = code;
        $('copy').classList.remove('hidden');
        network('友達の参加を待っています…');
        listeners.push(f.onValue(f.child(r, 'guest'), snap => begin(snap.val()), error));
      } else {
        const snap = await f.get(f.child(r, 'host'));
        if (!alive()) return;
        if (!snap.exists()) throw Error('ルームがありません');
        begin(snap.val());
        listeners.push(f.onValue(f.child(r, 'host'), s => {
          if (!s.exists()) error(Error('ルームが終了しました'));
        }, error));
      }
    } catch (e) { error(e); }
  };
  $('host').onclick = () => online(true);
  $('join').onclick = () => online(false);
  document.querySelector('.footer').textContent = 'CHARGING BREAK · 試作版 1.1 Firebase';
})();
