/*
 * Bộ não của máy đánh cờ vua: tìm nước đi bằng alpha-beta. Chạy trong luồng riêng trên máy chủ (nghi.js), trên Cloudflare (mang/may-nghi.js),
 * và ngay trong trình duyệt khi người chơi xin gợi ý hoặc xem lại ván.
 * Bên 0 là Trắng, 1 là Đen. Quân = bên * 8 + loại, ô trống là 0. Bàn cờ 128 ô: ô = hàng * 16 + cột, (ô & 0x88) khác 0 là ra ngoài bàn.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./chess.js'));
  else root.ChessAI = factory(root.ChessRules);
})(typeof self !== 'undefined' ? self : this, function (C) {
  // depth: số nước nhìn trước tối đa. ms: thời gian nghĩ tối đa. noise: độ nhiễu khi chấm thế cờ (một Tốt khoảng 90), càng lớn đánh càng ẩu.
  // slip: tỉ lệ nước đi chỉ nhìn đúng một nước, như người mới chơi hay sót. nodes: số thế cờ được xét tối đa, vì trên Cloudflare đồng hồ đứng yên trong lúc tính.
  const LEVELS = {
    easy: { depth: 2, ms: 500, noise: 120, slip: .35 },
    medium: { depth: 3, ms: 1000, noise: 30, slip: .04 },
    hard: { depth: 40, ms: 3000, noise: 3, slip: 0 }
  };
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const TYPE = { p: P, n: N, b: B, r: R, q: Q, k: K };
  const MATE = 30000, BIG = 29000, MAXPLY = 64;

  // Điểm quân và điểm vị trí, nhìn từ phía Trắng (hàng đầu là hàng 8). Mỗi quân có hai bảng: lúc còn đông quân và lúc tàn cuộc. Số liệu là bộ PeSTO công khai của Ronald Friederich.
  const MG = [0, 82, 337, 365, 477, 1025, 0], EG = [0, 94, 281, 297, 512, 936, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
  const T_MG = [[], [0, 0, 0, 0, 0, 0, 0, 0, 98, 134, 61, 95, 68, 126, 34, -11, -6, 7, 26, 31, 65, 56, 25, -20, -14, 13, 6, 21, 23, 12, 17, -23, -27, -2, -5, 12, 17, 6, 10, -25, -26, -4, -4, -10, 3, 3, 33, -12, -35, -1, -20, -23, -15, 24, 38, -22, 0, 0, 0, 0, 0, 0, 0, 0],
    [-167, -89, -34, -49, 61, -97, -15, -107, -73, -41, 72, 36, 23, 62, 7, -17, -47, 60, 37, 65, 84, 129, 73, 44, -9, 17, 19, 53, 37, 69, 18, 22, -13, 4, 16, 13, 28, 19, 21, -8, -23, -9, 12, 10, 19, 17, 25, -16, -29, -53, -12, -3, -1, 18, -14, -19, -105, -21, -58, -33, -17, -28, -19, -23],
    [-29, 4, -82, -37, -25, -42, 7, -8, -26, 16, -18, -13, 30, 59, 18, -47, -16, 37, 43, 40, 35, 50, 37, -2, -4, 5, 19, 50, 37, 37, 7, -2, -6, 13, 13, 26, 34, 12, 10, 4, 0, 15, 15, 15, 14, 27, 18, 10, 4, 15, 16, 0, 7, 21, 33, 1, -33, -3, -14, -21, -13, -12, -39, -21],
    [32, 42, 32, 51, 63, 9, 31, 43, 27, 32, 58, 62, 80, 67, 26, 44, -5, 19, 26, 36, 17, 45, 61, 16, -24, -11, 7, 26, 24, 35, -8, -20, -36, -26, -12, -1, 9, -7, 6, -23, -45, -25, -16, -17, 3, 0, -5, -33, -44, -16, -20, -9, -1, 11, -6, -71, -19, -13, 1, 17, 16, 7, -37, -26],
    [-28, 0, 29, 12, 59, 44, 43, 45, -24, -39, -5, 1, -16, 57, 28, 54, -13, -17, 7, 8, 29, 56, 47, 57, -27, -27, -16, -16, -1, 17, -2, 1, -9, -26, -9, -10, -2, -4, 3, -3, -14, 2, -11, -2, -5, 2, 14, 5, -35, -8, 11, 2, 8, 15, -3, 1, -1, -18, -9, 10, -15, -25, -31, -50],
    [-65, 23, 16, -15, -56, -34, 2, 13, 29, -1, -20, -7, -8, -4, -38, -29, -9, 24, 2, -16, -20, 6, 22, -22, -17, -20, -12, -27, -30, -25, -14, -36, -49, -1, -27, -39, -46, -44, -33, -51, -14, -14, -22, -46, -44, -30, -15, -27, 1, 7, -8, -64, -43, -16, 9, 8, -15, 36, 12, -54, 8, -28, 24, 14]];
  const T_EG = [[], [0, 0, 0, 0, 0, 0, 0, 0, 178, 173, 158, 134, 147, 132, 165, 187, 94, 100, 85, 67, 56, 53, 82, 84, 32, 24, 13, 5, -2, 4, 17, 17, 13, 9, -3, -7, -7, -8, 3, -1, 4, 7, -6, 1, 0, -5, -1, -8, 13, 8, 8, 10, 13, 0, 2, -7, 0, 0, 0, 0, 0, 0, 0, 0],
    [-58, -38, -13, -28, -31, -27, -63, -99, -25, -8, -25, -2, -9, -25, -24, -52, -24, -20, 10, 9, -1, -9, -19, -41, -17, 3, 22, 22, 22, 11, 8, -18, -18, -6, 16, 25, 16, 17, 4, -18, -23, -3, -1, 15, 10, -3, -20, -22, -42, -20, -10, -5, -2, -20, -23, -44, -29, -51, -23, -15, -22, -18, -50, -64],
    [-14, -21, -11, -8, -7, -9, -17, -24, -8, -4, 7, -12, -3, -13, -4, -14, 2, -8, 0, -1, -2, 6, 0, 4, -3, 9, 12, 9, 14, 10, 3, 2, -6, 3, 13, 19, 7, 10, -3, -9, -12, -3, 8, 10, 13, 3, -7, -15, -14, -18, -7, -1, 4, -9, -15, -27, -23, -9, -23, -5, -9, -16, -5, -17],
    [13, 10, 18, 15, 12, 12, 8, 5, 11, 13, 13, 11, -3, 3, 8, 3, 7, 7, 7, 5, 4, -3, -5, -3, 4, 3, 13, 1, 2, 1, -1, 2, 3, 5, 8, 4, -5, -6, -8, -11, -4, 0, -5, -1, -7, -12, -8, -16, -6, -6, 0, 2, -9, -9, -11, -3, -9, 2, 3, -1, -5, -13, 4, -20],
    [-9, 22, 22, 27, 27, 19, 10, 20, -17, 20, 32, 41, 58, 25, 30, 0, -20, 6, 9, 49, 47, 35, 19, 9, 3, 22, 24, 45, 57, 40, 57, 36, -18, 28, 19, 47, 31, 34, 39, 23, -16, -27, 15, 6, 9, 17, 10, 5, -22, -23, -30, -16, -16, -23, -36, -32, -33, -28, -22, -43, -5, -32, -20, -41],
    [-74, -35, -18, -18, -11, 15, 4, -17, -12, 17, 14, 17, 17, 38, 23, 11, 10, 17, 23, 15, 20, 45, 44, 13, -8, 22, 24, 27, 26, 33, 26, 3, -18, -4, 21, 24, 27, 23, 9, -11, -19, -3, 11, 21, 23, 16, 7, -9, -27, -11, 4, 13, 14, 4, -5, -17, -53, -34, -21, -11, -28, -14, -24, -43]];

  const to88 = i => (i >> 3) * 16 + (i & 7), to64 = s => (s >> 4) * 8 + (s & 7);
  const mgT = [], egT = [], z1 = [], z2 = [];
  let seed = 20261231;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }; // số cố định, mở máy lần nào cũng như nhau
  for (let p = 0; p < 16; p++) {
    const t = p & 7, a = new Int32Array(128), b = new Int32Array(128), x = new Int32Array(128), y = new Int32Array(128);
    if (t && t < 7) for (let i = 0; i < 64; i++) {
      const s = to88(i), j = p < 8 ? i : i ^ 56, sign = p < 8 ? 1 : -1;
      a[s] = sign * (MG[t] + T_MG[t][j]); b[s] = sign * (EG[t] + T_EG[t][j]); x[s] = rnd(); y[s] = rnd();
    }
    mgT.push(a); egT.push(b); z1.push(x); z2.push(y);
  }
  const zTurn = [rnd(), rnd()], zCastle = Array.from({ length: 16 }, () => [rnd(), rnd()]), zEp = Array.from({ length: 8 }, () => [rnd(), rnd()]);

  const bd = new Int8Array(128), king = [0, 0];
  let turn = 0, castle = 0, ep = -1, half = 0, h1 = 0, h2 = 0, mg = 0, eg = 0, phase = 0, top = 0;
  // Quyền nhập thành: 1 Trắng cánh Vua, 2 Trắng cánh Hậu, 4 Đen cánh Vua, 8 Đen cánh Hậu. keepC[ô] là phần còn lại sau khi có quân rời hoặc tới ô đó.
  const keepC = new Uint8Array(128).fill(15);
  keepC[to88(60)] = 12; keepC[to88(63)] = 14; keepC[to88(56)] = 13; keepC[to88(4)] = 3; keepC[to88(7)] = 11; keepC[to88(0)] = 7;
  const HIST = 2048, stk = new Int32Array(HIST * 10);

  const put = (s, p) => { bd[s] = p; h1 ^= z1[p][s]; h2 ^= z2[p][s]; mg += mgT[p][s]; eg += egT[p][s]; phase += PHASE[p & 7]; if ((p & 7) === K) king[p >> 3] = s; };
  const take = s => { const p = bd[s]; bd[s] = 0; h1 ^= z1[p][s]; h2 ^= z2[p][s]; mg -= mgT[p][s]; eg -= egT[p][s]; phase -= PHASE[p & 7]; };

  const DIRS = [[], [], [33, 31, 18, 14, -33, -31, -18, -14], [17, 15, -17, -15], [16, -16, 1, -1], [17, 15, -17, -15, 16, -16, 1, -1], [17, 15, -17, -15, 16, -16, 1, -1]].map(a => Int32Array.from(a));

  function attacked(s, by) {
    const c = by * 8, back = by ? -16 : 16; // Tốt Trắng đi lên (ô giảm), nên quân bắt đứng ở phía dưới
    let q = s + back - 1; if (!(q & 0x88) && bd[q] === c + P) return true;
    q += 2; if (!(q & 0x88) && bd[q] === c + P) return true;
    for (let i = 0; i < 8; i++) {
      q = s + DIRS[N][i]; if (!(q & 0x88) && bd[q] === c + N) return true;
      const d = DIRS[Q][i];
      q = s + d;
      if (q & 0x88) continue;
      if (bd[q] === c + K) return true;
      while (!(q & 0x88) && !bd[q]) q += d;
      if (!(q & 0x88)) { const p = bd[q]; if (p === c + Q || p === c + (i < 4 ? B : R)) return true; }
    }
    return false;
  }
  const inCheck = side => attacked(king[side], side ^ 1);

  // Nước đi gói trong một số: từ | đến << 7 | quân phong << 14 | loại << 17 (1 bắt tốt qua đường, 2 nhập thành, 3 tốt đi hai ô).
  function make(m) {
    const from = m & 127, to = m >> 7 & 127, promo = m >> 14 & 7, kind = m >> 17, p = bd[from], k = top++ * 10;
    stk[k] = m; stk[k + 1] = castle; stk[k + 2] = ep; stk[k + 3] = half; stk[k + 4] = h1; stk[k + 5] = h2; stk[k + 6] = mg; stk[k + 7] = eg; stk[k + 8] = phase;
    const eat = kind === 1 ? to + (turn ? -16 : 16) : to;
    stk[k + 9] = bd[eat];
    half = bd[eat] || (p & 7) === P ? 0 : half + 1;
    if (bd[eat]) take(eat);
    take(from); put(to, promo ? turn * 8 + promo : p);
    if (kind === 2) { const r = to > from ? to + 1 : to - 2, rp = bd[r]; take(r); put((from + to) / 2, rp); }
    if (ep >= 0) { h1 ^= zEp[ep & 7][0]; h2 ^= zEp[ep & 7][1]; }
    ep = -1;
    if (kind === 3) { // chỉ ghi khi đối thủ có Tốt đứng cạnh, để hai thế cờ giống nhau có cùng mã
      const foe = (turn ^ 1) * 8 + P;
      if ((!((to + 1) & 0x88) && bd[to + 1] === foe) || (!((to - 1) & 0x88) && bd[to - 1] === foe)) { ep = (from + to) / 2; h1 ^= zEp[ep & 7][0]; h2 ^= zEp[ep & 7][1]; }
    }
    const c = castle & keepC[from] & keepC[to];
    if (c !== castle) { h1 ^= zCastle[castle][0] ^ zCastle[c][0]; h2 ^= zCastle[castle][1] ^ zCastle[c][1]; castle = c; }
    turn ^= 1; h1 ^= zTurn[0]; h2 ^= zTurn[1];
  }
  function unmake() {
    const k = --top * 10, m = stk[k], from = m & 127, to = m >> 7 & 127, kind = m >> 17;
    turn ^= 1;
    const p = m >> 14 & 7 ? turn * 8 + P : bd[to];
    bd[to] = 0; bd[from] = p;
    if ((p & 7) === K) king[turn] = from;
    if (kind === 2) { const r = to > from ? to + 1 : to - 2, mid = (from + to) / 2; bd[r] = bd[mid]; bd[mid] = 0; }
    if (stk[k + 9]) bd[kind === 1 ? to + (turn ? -16 : 16) : to] = stk[k + 9];
    castle = stk[k + 1]; ep = stk[k + 2]; half = stk[k + 3]; h1 = stk[k + 4]; h2 = stk[k + 5]; mg = stk[k + 6]; eg = stk[k + 7]; phase = stk[k + 8];
  }
  function skip() { // nhường lượt
    const k = top++ * 10;
    stk[k] = 0; stk[k + 2] = ep; stk[k + 3] = half; stk[k + 4] = h1; stk[k + 5] = h2;
    if (ep >= 0) { h1 ^= zEp[ep & 7][0]; h2 ^= zEp[ep & 7][1]; }
    ep = -1; half = 0; turn ^= 1; h1 ^= zTurn[0]; h2 ^= zTurn[1];
  }
  function unskip() { const k = --top * 10; ep = stk[k + 2]; half = stk[k + 3]; h1 = stk[k + 4]; h2 = stk[k + 5]; turn ^= 1; }

  const lists = Array.from({ length: MAXPLY + 34 }, () => ({ m: new Int32Array(256), v: new Int32Array(256) }));
  // Sinh nước đi (chưa xét Vua có bị chiếu không). loud: chỉ nước ăn quân và phong Hậu.
  function gen(list, loud) {
    const out = list.m, me = turn * 8;
    let n = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = bd[s];
      if (!p || (p >> 3) !== turn) continue;
      const t = p & 7;
      if (t === P) {
        const d = turn ? 16 : -16, r = s >> 4, last = r === (turn ? 6 : 1), one = s + d;
        for (let dx = -1; dx <= 1; dx += 2) {
          const q = one + dx;
          if (q & 0x88) continue;
          if (bd[q] && (bd[q] >> 3) !== turn) {
            if (last) for (let x = Q; x >= (loud ? Q : N); x--) out[n++] = s | q << 7 | x << 14; else out[n++] = s | q << 7;
          } else if (q === ep) out[n++] = s | q << 7 | 1 << 17;
        }
        if (!bd[one]) {
          if (last) for (let x = Q; x >= (loud ? Q : N); x--) out[n++] = s | one << 7 | x << 14;
          else if (!loud) {
            out[n++] = s | one << 7;
            if (r === (turn ? 1 : 6) && !bd[one + d]) out[n++] = s | (one + d) << 7 | 3 << 17;
          }
        }
        continue;
      }
      const dirs = DIRS[t], far = t >= B && t <= Q;
      for (let i = 0; i < dirs.length; i++) {
        for (let q = s + dirs[i]; !(q & 0x88); q += dirs[i]) {
          if (bd[q]) { if ((bd[q] >> 3) !== turn) out[n++] = s | q << 7; break; }
          if (!loud) out[n++] = s | q << 7;
          if (!far) break;
        }
      }
      if (t === K && !loud && castle & (turn ? 12 : 3) && !inCheck(turn)) {
        if (castle & (turn ? 4 : 1) && !bd[s + 1] && !bd[s + 2] && !attacked(s + 1, turn ^ 1)) out[n++] = s | (s + 2) << 7 | 2 << 17;
        if (castle & (turn ? 8 : 2) && !bd[s - 1] && !bd[s - 2] && !bd[s - 3] && !attacked(s - 1, turn ^ 1)) out[n++] = s | (s - 2) << 7 | 2 << 17;
      }
    }
    return n;
  }

  // Chấm thế cờ, nhìn từ bên đang đến lượt.
  const PASS = [0, 5, 10, 20, 38, 65, 105, 0];
  const pawns = [new Int8Array(10), new Int8Array(10)], back = [new Int8Array(10), new Int8Array(10)];
  let noise = 0;
  function evaluate() {
    let a = mg, b = eg; // a lúc còn đông quân, b lúc tàn cuộc
    const men = [0, 0], bishops = [0, 0];
    for (let c = 0; c < 2; c++) { pawns[c].fill(0); back[c].fill(c ? 9 : -1); }
    // back[bên][cột]: hàng của Tốt đứng gần đáy nhà nhất, để biết Tốt nào đã thông.
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = bd[s];
      if ((p & 7) !== P) continue;
      const c = p >> 3, f = (s & 7) + 1, r = s >> 4;
      pawns[c][f]++;
      if (c ? r < back[1][f] : r > back[0][f]) back[c][f] = r;
    }
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = bd[s];
      if (!p) continue;
      const c = p >> 3, t = p & 7, sign = c ? -1 : 1, f = (s & 7) + 1, r = s >> 4;
      if (t === P) {
        const foe = back[c ^ 1];
        if (pawns[c][f] > 1) { a -= sign * 6; b -= sign * 12; }
        if (!pawns[c][f - 1] && !pawns[c][f + 1]) { a -= sign * 9; b -= sign * 11; }
        // foe[] mặc định là 9 (Đen) hoặc -1 (Trắng) khi cột trống
        const free = c ? foe[f - 1] <= r && foe[f] <= r && foe[f + 1] <= r : foe[f - 1] >= r && foe[f] >= r && foe[f + 1] >= r;
        if (free) {
          const far = c ? r : 7 - r, stop = s + (c ? 16 : -16), mine = king[c], his = king[c ^ 1];
          const gap = k => Math.max(Math.abs((k >> 4) - (stop >> 4)), Math.abs((k & 7) - (stop & 7)));
          a += sign * (PASS[far] >> 1);
          b += sign * (PASS[far] + (far > 2 ? (gap(his) - gap(mine)) * far * 1.5 | 0 : 0) - (bd[stop] ? PASS[far] >> 2 : 0));
        }
        men[c] += 1;
      } else if (t === K) {
        // Hàng Tốt che trước Vua, chỉ đáng kể khi đối thủ còn nhiều quân mạnh.
        let hole = 0;
        for (let x = Math.max(1, f - 1); x <= Math.min(8, f + 1); x++) {
          const near = c ? back[1][x] : back[0][x];
          if (!pawns[c][x]) hole += pawns[c ^ 1][x] ? 14 : 22; else if (Math.abs(near - r) > 2) hole += 8;
        }
        a -= sign * hole;
      } else {
        men[c] += 10;
        if (t === B && ++bishops[c] === 2) { a += sign * 28; b += sign * 45; }
        if (t === R && !pawns[c][f]) { a += sign * (pawns[c ^ 1][f] ? 12 : 26); b += sign * 10; }
        let n = 0;
        const dirs = DIRS[t], foe = king[c ^ 1];
        let near = 0;
        for (let i = 0; i < dirs.length; i++) {
          for (let q = s + dirs[i]; !(q & 0x88); q += dirs[i]) {
            const x = bd[q];
            if (!x || (x >> 3) !== c) {
              n++;
              const dr = (q >> 4) - (foe >> 4), df = (q & 7) - (foe & 7);
              if (dr <= 1 && dr >= -1 && df <= 1 && df >= -1) near++;
            }
            if (x || t === N) break;
          }
        }
        if (t === N) { a += sign * (n - 4) * 4; b += sign * (n - 4) * 4; }
        else if (t === B) { a += sign * (n - 6) * 5; b += sign * (n - 6) * 5; }
        else if (t === R) { a += sign * (n - 7) * 2; b += sign * (n - 7) * 4; }
        else { a += sign * (n - 13); b += sign * (n - 13) * 2; }
        if (near) a += sign * near * (t === Q ? 9 : t === R ? 8 : 6);
      }
    }
    const ph = Math.min(24, phase);
    let v = (a * ph + b * (24 - ph)) / 24 | 0;
    // Bên hơn quân mà không còn Tốt thì phải đủ quân mới thắng được. Đối thủ chỉ còn Vua thì dồn Vua đó vào góc.
    const up = v > 0 ? 0 : 1, lone = men[up ^ 1] === 0;
    if (men[up] < 11 && men[up] % 10 === 0) { if (phase < 2) v = 0; } else if (men[up] === 20 && phase === 2 && lone && !bishops[up]) v = 0; // hai Mã không chiếu bí được
    if (lone && v) {
      const k = king[up ^ 1], m = king[up], cd = Math.max(3 - (k >> 4), (k >> 4) - 4) + Math.max(3 - (k & 7), (k & 7) - 4);
      const near = 14 - Math.abs((k >> 4) - (m >> 4)) - Math.abs((k & 7) - (m & 7));
      v += (up ? -1 : 1) * (cd * 12 + near * 5);
    }
    if (noise) v += ((h1 >>> 7) % (2 * noise + 1)) - noise;
    return (turn ? -v : v) + 10;
  }

  // Bảng nhớ các thế cờ đã xét, giữ lại giữa các lần nghĩ. Mỗi thế cờ có hai ngăn kề nhau: ngăn đầu ưu tiên kết quả sâu của lần nghĩ này, ngăn sau luôn nhận kết quả mới.
  const BITS = 19, SIZE = 1 << BITS, tKey = new Int32Array(SIZE), tMove = new Int32Array(SIZE), tVal = new Int16Array(SIZE), tInfo = new Int16Array(SIZE), tAge = new Uint8Array(SIZE); // info = tầng * 4 + loại (1 đúng, 2 ít nhất, 3 nhiều nhất)
  let age = 0, tNoise = 0;
  const killers = new Int32Array((MAXPLY + 2) * 2), hist = new Int32Array(16 * 128);
  let nodes = 0, stopped = false, stopAt = 0, maxNodes = Infinity;
  const tick = () => { if (++nodes >= maxNodes || ((nodes & 2047) === 0 && Date.now() > stopAt)) stopped = true; };

  // Thế cờ này đã có trong ván chưa. Lặp trong lúc tính thì coi như hòa.
  function repeated() {
    for (let i = top - 4, end = Math.max(0, top - half); i >= end; i -= 2) if (stk[i * 10 + 4] === h1 && stk[i * 10 + 5] === h2) return true;
    return false;
  }
  function score(list, n, hash, ply) {
    const { m, v } = list;
    for (let i = 0; i < n; i++) {
      const x = m[i], from = x & 127, to = x >> 7 & 127, eat = bd[to] & 7, promo = x >> 14 & 7;
      if (x === hash) v[i] = 1 << 30;
      else if (eat || x >> 17 === 1) v[i] = (1 << 24) + (eat || P) * 64 - (bd[from] & 7) + promo * 100;
      else if (promo) v[i] = promo === Q ? (1 << 24) + 600 : -1000;
      else if (x === killers[ply * 2]) v[i] = (1 << 23) + 1;
      else if (x === killers[ply * 2 + 1]) v[i] = 1 << 23;
      else v[i] = hist[bd[from] * 128 + to];
    }
  }
  function next(list, i, n) { // đưa nước hứa hẹn nhất trong phần còn lại lên trước
    const { m, v } = list;
    let k = i;
    for (let j = i + 1; j < n; j++) if (v[j] > v[k]) k = j;
    if (k !== i) { const a = m[i], b = v[i]; m[i] = m[k]; v[i] = v[k]; m[k] = a; v[k] = b; }
    return m[i];
  }
  const WORTH = [0, 90, 320, 340, 500, 950, 20000];
  // Ô này có Tốt của bên by canh giữ không.
  const pawnGuard = (s, by) => { const r = s + (by ? -16 : 16), p = by * 8 + P; return (!((r - 1) & 0x88) && bd[r - 1] === p) || (!((r + 1) & 0x88) && bd[r + 1] === p); };

  // Chỉ xét tiếp các nước ăn quân cho tới khi thế cờ yên, để không chấm điểm giữa lúc đang đổi quân.
  function quiet(alpha, beta, ply) {
    tick();
    if (stopped) return 0;
    const check = inCheck(turn);
    let best = -MATE + ply;
    if (!check || ply > MAXPLY + 20) {
      best = evaluate();
      if (best >= beta || ply > MAXPLY + 30) return best;
      if (best > alpha) alpha = best;
    }
    const list = lists[ply], n = gen(list, !check), me = turn, stand = best;
    score(list, n, 0, Math.min(ply, MAXPLY));
    for (let i = 0; i < n; i++) {
      const m = next(list, i, n), to = m >> 7 & 127, eat = bd[to] & 7;
      if (!check && !(m >> 14 & 7)) {
        const gain = WORTH[eat || P], cost = WORTH[bd[m & 127] & 7];
        if (stand + gain + 160 < alpha) continue;
        if (cost > gain + 50 && pawnGuard(to, me ^ 1)) continue;
      }
      make(m);
      if (inCheck(me)) { unmake(); continue; }
      const v = -quiet(-beta, -alpha, ply + 1);
      unmake();
      if (stopped) return 0;
      if (v > best) { best = v; if (v > alpha) { alpha = v; if (v >= beta) break; } }
    }
    return best;
  }

  const LMR = Array.from({ length: 64 }, (_, d) => Int8Array.from({ length: 256 }, (_, i) => (d && i ? .6 + Math.log(d) * Math.log(i) / 2.3 : 0)));
  function search(depth, alpha, beta, ply, canSkip) {
    if (half >= 100 || repeated()) return 0;
    const check = inCheck(turn);
    if (check) depth++;
    if (depth <= 0 || ply >= MAXPLY) return quiet(alpha, beta, ply);
    tick();
    if (stopped) return 0;
    // Đã có đường chiếu bí nhanh hơn thì khỏi tìm tiếp.
    if (alpha < -MATE + ply) alpha = -MATE + ply;
    if (beta > MATE - ply - 1) beta = MATE - ply - 1;
    if (alpha >= beta) return alpha;

    const home = h1 & (SIZE - 2), code = h2, slot = tKey[home] === h2 ? home : tKey[home + 1] === h2 ? home + 1 : -1, wide = beta - alpha > 1;
    let hash = 0;
    if (slot >= 0) {
      hash = tMove[slot];
      const info = tInfo[slot], kind = info & 3;
      let v = tVal[slot];
      if (v > BIG) v -= ply; else if (v < -BIG) v += ply;
      if (!wide && info >> 2 >= depth && half < 90 && (kind === 1 || (kind === 2 ? v >= beta : v <= alpha))) return v;
    }
    const still = check ? 0 : evaluate();
    if (!check && !wide && Math.abs(beta) < BIG) {
      if (depth <= 6 && still - 80 * depth >= beta) return still;
      if (depth <= 2 && still + 250 * depth < alpha) { const v = quiet(alpha, beta, ply); if (v <= alpha) return v; }
      // Nhường hẳn một lượt mà vẫn tốt thì nhánh này không cần xét kỹ. Tàn cuộc chỉ còn Tốt thì không dùng được.
      if (canSkip && depth >= 3 && still >= beta && hasMen(turn)) {
        skip();
        const v = -search(depth - 3 - (depth / 4 | 0) - Math.min(2, (still - beta) / 200 | 0), -beta, -beta + 1, ply + 1, false);
        unskip();
        if (stopped) return 0;
        if (v >= beta) return v > BIG ? beta : v;
      }
    }
    if (!hash && depth >= 6) depth--;

    const list = lists[ply], n = gen(list, false), me = turn;
    score(list, n, hash, ply);
    let best = -MATE, bestMove = 0, tried = 0, kind = 3;
    for (let i = 0; i < n; i++) {
      const m = next(list, i, n), calm = !bd[m >> 7 & 127] && !(m >> 14 & 7) && m >> 17 !== 1, at = bd[m & 127] * 128 + (m >> 7 & 127);
      if (calm && !wide && !check && tried && best > -BIG && depth <= 5 && (tried > 5 + depth * depth * 2 || (depth <= 3 && still + 110 * depth + 60 < alpha))) continue;
      make(m);
      if (inCheck(me)) { unmake(); continue; }
      tried++;
      let v;
      if (tried === 1) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let less = 0;
        if (depth >= 3 && tried > 3 && calm && !check) {
          less = LMR[Math.min(63, depth)][Math.min(255, tried)];
          if (wide) less--;
          if (inCheck(turn)) less--;
          if (hist[at] > 4000) less--;
          less = Math.max(0, Math.min(depth - 2, less));
        }
        v = -search(depth - 1 - less, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && less && !stopped) v = -search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && v < beta && !stopped) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      unmake();
      if (stopped) return 0;
      if (v > best) {
        best = v; bestMove = m;
        if (v > alpha) {
          alpha = v; kind = 1;
          if (v >= beta) {
            kind = 2;
            if (calm) {
              if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
              hist[at] += depth * depth;
              if (hist[at] > 1 << 20) for (let j = 0; j < hist.length; j++) hist[j] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!tried) return check ? -MATE + ply : 0;
    const to = tKey[home] === code || tAge[home] !== age || depth >= tInfo[home] >> 2 ? home : home + 1;
    tKey[to] = code; tMove[to] = bestMove; tInfo[to] = Math.min(depth, 100) * 4 + kind; tAge[to] = age;
    tVal[to] = best > BIG ? best + ply : best < -BIG ? best - ply : best;
    return best;
  }
  function hasMen(side) {
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = bd[s];
      if (p && p >> 3 === side && (p & 7) !== P && (p & 7) !== K) return true;
    }
    return false;
  }

  // Bày thế cờ ban đầu (hoặc from, thế cờ của chess.js) rồi đi lại các nước của ván.
  function setup(moves, from) {
    const st = from || C.start();
    bd.fill(0); h1 = h2 = mg = eg = phase = top = 0;
    st.b.forEach((c, i) => { if (c !== '.') put(to88(i), (C.isWhite(c) ? 0 : 8) + TYPE[c.toLowerCase()]); });
    turn = st.white ? 0 : 1; half = st.half;
    castle = ['K', 'Q', 'k', 'q'].reduce((a, k, i) => a | (st.castle.includes(k) ? 1 << i : 0), 0);
    ep = st.ep >= 0 ? to88(st.ep) : -1;
    if (turn) { h1 ^= zTurn[0]; h2 ^= zTurn[1]; }
    h1 ^= zCastle[castle][0]; h2 ^= zCastle[castle][1];
    if (ep >= 0) { h1 ^= zEp[ep & 7][0]; h2 ^= zEp[ep & 7][1]; }
    for (const mv of moves) {
      const [f, t, p] = mv, a = to88(f), b = to88(t), k = bd[a] & 7;
      make(a | b << 7 | (p ? TYPE[p] << 14 : 0) | (k === P && b === ep ? 1 : k === K && Math.abs(b - a) === 2 ? 2 : k === P && Math.abs(b - a) === 32 ? 3 : 0) << 17);
    }
  }
  const out = m => { const a = [to64(m & 127), to64(m >> 7 & 127)], p = m >> 14 & 7; return p ? [...a, '?pnbrqk'[p]] : a; };
  const pickOne = list => list[Math.floor(Math.random() * list.length)];

  // Chọn nước đi. moves: các nước đã đi từ đầu ván. Trả về [từ, đến] hoặc [từ, đến, quân phong], null nếu hết nước.
  // pick.info ghi lại số tầng, số thế cờ và điểm (nhìn từ bên đang đi, một Tốt khoảng 100; trên 29000 là thấy chiếu bí).
  function pick(moves, level, from) {
    const L = typeof level === 'string' ? LEVELS[level] : level;
    // Ván dài quá sức chứa của HIST thì chỉ đi lại phần cuối, đủ để biết thế cờ có lặp lại không.
    const cut = moves.length > 1500 ? moves.length - 200 : 0;
    setup(moves.slice(cut), cut ? moves.slice(0, cut).reduce(C.make, from || C.start()) : from);
    nodes = 0; stopped = false; noise = L.noise || 0; stopAt = Date.now() + L.ms; maxNodes = L.nodes || Infinity;
    killers.fill(0); hist.fill(0); age = (age + 1) & 255;
    if (noise !== tNoise) { tKey.fill(0); tNoise = noise; } // đổi cấp độ thì điểm đã nhớ không còn đúng
    const list = lists[0], n = gen(list, false), me = turn, careless = Math.random() < (L.slip || 0);
    let root = [];
    for (const m of list.m.slice(0, n)) { make(m); if (!inCheck(me)) root.push({ m, v: 0 }); unmake(); }
    pick.info = { depth: 0, nodes: 0, score: 0 };
    if (!root.length) return null;
    if (!from && !L.study) {
      const seen = C.OPENINGS.filter(o => o.moves.length > moves.length && moves.every((mv, i) => C.sameMove(mv, o.moves[i])));
      if (seen.length) return pickOne(seen).moves[moves.length].slice();
    }
    if (root.length === 1 && !L.study) return out(root[0].m);
    root.sort(() => Math.random() - .5);
    let best = root[0].m, before = 0, reached = 0;
    for (let depth = 1; depth <= (careless ? 1 : L.depth); depth++) {
      let gap = 30, low = depth < 5 || Math.abs(before) > 2000 ? -MATE : before - gap, high = low === -MATE ? MATE : before + gap, alpha, win;
      for (;;) {
        alpha = low; win = null;
        for (let i = 0; i < root.length; i++) {
          const r = root[i];
          make(r.m);
          let v;
          if (careless) v = -evaluate(); // chỉ nhìn nước ngay trước mắt, không thấy đối thủ ăn lại
          else if (!i) v = -search(depth - 1, -high, -alpha, 1, true);
          else {
            v = -search(depth - 1, -alpha - 1, -alpha, 1, true);
            if (v > alpha && !stopped) v = -search(depth - 1, -high, -alpha, 1, true);
          }
          unmake();
          if (stopped) break;
          if (v > alpha) { alpha = v; win = r; best = r.m; if (v >= high) break; }
        }
        if (stopped) break;
        if (!win) { if (low === -MATE) break; low = -MATE; continue; }
        root = [win, ...root.filter(r => r !== win)];
        if (alpha >= high && high !== MATE) { high = MATE; continue; }
        break;
      }
      if (stopped || !win) break;
      reached = depth; before = alpha;
      if (Math.abs(alpha) > BIG && depth > MATE - Math.abs(alpha)) break; // đã thấy chiếu bí
      if (L.depth > 10 && (Date.now() - (stopAt - L.ms) > L.ms * .6 || nodes > maxNodes * .6)) break; // không kịp xong thêm một tầng
    }
    pick.info = { depth: reached, nodes, score: before };
    return out(best);
  }

  // Dùng cho phép thử: đếm số thế cờ sau depth nước.
  function perft(depth, ply = 0) {
    const list = lists[ply], n = gen(list, false), me = turn;
    let sum = 0;
    for (let i = 0; i < n; i++) { make(list.m[i]); if (!inCheck(me)) sum += depth > 1 ? perft(depth - 1, ply + 1) : 1; unmake(); }
    return sum;
  }
  return { pick, LEVELS, setup, perft, evaluate, BIG, MATE };
});
