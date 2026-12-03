// 근무 보드 — Firebase 로그인·저장소 연결
// 페이지 스크립트(index.html)는 window.claude.use('db'|'user')로 이 연결을 받아 씁니다.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, getRedirectResult, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, setDoc, deleteDoc, onSnapshot, collection, query, where, orderBy, limit, getDocs
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyA0Uwz_Mi6Z__mJexImTnV4yI_RlPAt8Tg',
  authDomain: 'shift-board-b3a69.firebaseapp.com',
  projectId: 'shift-board-b3a69',
  storageBucket: 'shift-board-b3a69.firebasestorage.app',
  messagingSenderId: '107603941592',
  appId: '1:107603941592:web:12bda67190781eccfa1fad'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
let fs;
try { fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
catch { fs = initializeFirestore(app, {}); }

const gate = document.getElementById('gate');
const box = document.getElementById('gbox');
function h(t, a = {}, ...kids) {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(a)) {
    if (v == null || v === false) continue;
    if (k === 'text') e.textContent = v;
    else if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => c != null && c !== false && e.append(c));
  return e;
}
const head = (title, sub) => [h('img', { src: 'icon-192.png', alt: '' }), h('h1', { text: title }), sub ? h('p', { text: sub }) : null];
const show = (...nodes) => { box.replaceChildren(...nodes.flat()); gate.hidden = false; };

// 페이지 코드가 쓰는 저장소 모양(db.doc(path).set/onSnapshot/delete, db.collection(name).onSnapshot)에 맞춘 연결
const P = p => p.replace(/^sched(?=\/|$)/, 'users');
const dbShim = {
  doc: path => {
    const r = doc(fs, P(path));
    return {
      set: v => setDoc(r, v),
      delete: () => deleteDoc(r),
      onSnapshot: (f, e) => onSnapshot(r, s => f({ data: () => (s.exists() ? s.data() : undefined) }), e)
    };
  },
  collection: name => {
    const wrap = s => ({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) });
    const make = q => ({
      onSnapshot: (f, e) => onSnapshot(q, s => f(wrap(s)), e),
      get: () => getDocs(q).then(wrap)
    });
    const base = collection(fs, P(name));
    return {
      ...make(base),
      // 필요한 것만 불러오기: { where: [[필드, 비교, 값]], orderBy: [필드, 'asc'|'desc'], limit: 개수 }
      query: (o = {}) => {
        const parts = [];
        (o.where || []).forEach(w => parts.push(where(w[0], w[1], w[2])));
        if (o.orderBy) parts.push(orderBy(o.orderBy[0], o.orderBy[1] || 'asc'));
        if (o.limit) parts.push(limit(o.limit));
        return make(query(base, ...parts));
      }
    };
  }
};

const ERR = {
  'auth/invalid-credential': '이메일이나 비밀번호가 맞지 않아요.',
  'auth/wrong-password': '이메일이나 비밀번호가 맞지 않아요.',
  'auth/user-not-found': '가입된 이메일이 아니에요. 처음이면 \'가입하기\'를 눌러 주세요.',
  'auth/email-already-in-use': '이미 가입된 이메일이에요. 로그인해 주세요.',
  'auth/weak-password': '비밀번호는 6자 이상으로 해 주세요.',
  'auth/invalid-email': '이메일 주소를 확인해 주세요.',
  'auth/too-many-requests': '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.',
  'auth/operation-not-allowed': '이 로그인 방식이 아직 켜져 있지 않아요. 관리자에게 알려 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/popup-closed-by-user': '로그인 창이 닫혔어요. 다시 눌러 주세요.'
};
const msg = e => ERR[e && e.code] || '로그인하지 못했어요. 다시 해 주세요.';

function showLogin(mode = 'in', note = '') {
  const err = h('p', { class: 'gerr', text: note });
  const email = h('input', { type: 'email', id: 'g-email', placeholder: '이메일', autocomplete: 'email', 'aria-label': '이메일' });
  const pw = h('input', { type: 'password', id: 'g-pw', placeholder: '비밀번호 (6자 이상)', autocomplete: mode === 'up' ? 'new-password' : 'current-password', 'aria-label': '비밀번호' });
  const name = mode === 'up' ? h('input', { id: 'g-name', placeholder: '이름 (앱에 보일 이름)', maxlength: '12', 'aria-label': '이름' }) : null;
  const google = h('button', { type: 'button', class: 'gg', onclick: async () => {
    err.textContent = '';
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) {
      err.textContent = (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment' || e.code === 'auth/web-storage-unsupported'))
        ? '이 기기에서는 구글 로그인 창을 열 수 없어요. 아래 이메일로 로그인해 주세요.' : msg(e);
    }
  } }, h('span', { text: 'G', style: 'font-weight:800;color:#4285f4' }), h('span', { text: '구글 계정으로 로그인' }));
  const form = h('form', { onsubmit: async ev => {
    ev.preventDefault(); err.textContent = '';
    const em = email.value.trim(), p = pw.value;
    if (!em || !p) { err.textContent = '이메일과 비밀번호를 넣어 주세요.'; return; }
    try {
      if (mode === 'up') {
        const c = await createUserWithEmailAndPassword(auth, em, p);
        const n = name && name.value.trim();
        if (n) { await updateProfile(c.user, { displayName: n }); }
        location.reload();
      } else { await signInWithEmailAndPassword(auth, em, p); }
    } catch (e) { err.textContent = msg(e); }
  } }, name, email, pw, h('button', { type: 'submit', class: 'pri', text: mode === 'up' ? '가입하고 시작하기' : '이메일로 로그인' }));
  show(head('근무 보드', '친구들과 함께 쓰는 교대근무 달력이에요.'), google, h('div', { class: 'or', text: '또는' }), form, err,
    h('button', { type: 'button', class: 'glink', text: mode === 'up' ? '이미 가입했어요 · 로그인하기' : '처음이에요 · 이메일로 가입하기', onclick: () => showLogin(mode === 'up' ? 'in' : 'up') }),
    mode === 'in' ? h('button', { type: 'button', class: 'glink', text: '비밀번호를 잊었어요', onclick: async () => {
      const em = email.value.trim(); if (!em) { err.textContent = '위에 이메일을 먼저 적어 주세요.'; return; }
      try { await sendPasswordResetEmail(auth, em); err.textContent = '비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.'; } catch (e) { err.textContent = msg(e); }
    } }) : null);
}

let asked = '';
function showWait(u) {
  const em = (u.email || '').toLowerCase();
  const note = h('p', { text: '가입 요청을 보내는 중…' });
  if (asked !== u.uid) {
    asked = u.uid;
    let g = '';
    try { g = localStorage.getItem('shiftboard-join') || ''; } catch {}
    const name = (u.displayName || '').trim().slice(0, 20);
    setDoc(doc(fs, 'requests/' + u.uid), { email: em, name, g, at: Date.now() })
      .then(() => { note.textContent = '가입 요청을 보냈어요. 관리자가 앱에서 승인하면 이 화면이 저절로 넘어가요.'; try { localStorage.setItem('shiftboard-req', u.uid); } catch {} })
      .catch(() => { note.textContent = '가입 요청을 보내지 못했어요. 관리자에게 아래 이메일을 직접 알려 주세요.'; });
  } else note.textContent = '가입 요청을 보냈어요. 관리자가 앱에서 승인하면 이 화면이 저절로 넘어가요.';
  show(head('승인을 기다리는 중', '이 앱은 관리자가 승인한 친구만 쓸 수 있어요.'),
    note,
    h('p', { text: (u.email || '').toLowerCase(), style: 'font-weight:700;color:var(--ink);font-size:17px;overflow-wrap:anywhere' }),
    h('button', { type: 'button', onclick: () => window.__signOut(), text: '다른 계정으로 로그인' }));
}

let entered = false, unsubCfg = null;
function enter(u) {
  gate.hidden = true;
  if (entered) return;
  entered = true;
  try {
    const prev = localStorage.getItem('shiftboard-uid');
    if (prev && prev !== u.uid) { localStorage.removeItem('shiftboard-v1'); localStorage.setItem('shiftboard-uid', u.uid); location.reload(); return; }
    localStorage.setItem('shiftboard-uid', u.uid);
    if (localStorage.getItem('shiftboard-req') === u.uid) {
      localStorage.removeItem('shiftboard-req');
      deleteDoc(doc(fs, 'requests/' + u.uid)).catch(() => {});
    }
  } catch {}
  const first = (u.displayName || '').trim().split(/\s+/)[0].slice(0, 12);
  window.__fbr({
    db: dbShim,
    user: {
      id: async () => u.uid,
      email: () => (u.email || '').toLowerCase(),
      profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: i === u.uid ? first : '' }])),
      can: async () => true
    }
  });
}

window.__signOut = async () => {
  try { localStorage.removeItem('shiftboard-v1'); localStorage.removeItem('shiftboard-uid'); } catch {}
  try { await signOut(auth); } catch {}
  location.reload();
};

getRedirectResult(auth).catch(() => {});
onAuthStateChanged(auth, u => {
  if (unsubCfg) { unsubCfg(); unsubCfg = null; }
  if (!u) { showLogin(); return; }
  show(head('근무 보드', '불러오는 중…'));
  const em = (u.email || '').toLowerCase();
  const ref = doc(fs, 'config/members');
  unsubCfg = onSnapshot(ref, s => {
    if (!s.exists()) {
      // 처음 로그인한 사람이 관리자가 돼요.
      setDoc(ref, { owner: u.uid, emails: em ? [em] : [] }).catch(() => showWait(u));
      return;
    }
    const c = s.data() || {};
    const ok = c.owner === u.uid || (Array.isArray(c.emails) && c.emails.includes(em));
    if (ok) enter(u); else { showWait(u); }
  }, () => showLogin('in', '정보를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 로그인해 주세요.'));
});

if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); }
