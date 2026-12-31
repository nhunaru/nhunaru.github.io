/*
 * Luật cờ vua dùng chung cho trình duyệt và máy chủ.
 * Bàn cờ: mảng 64 ô, chỉ số = y*8 + x, y = 0 là hàng 8 (bên Đen), y = 7 là hàng 1 (bên Trắng), x = 0 là cột a.
 * Quân Trắng viết hoa, quân Đen viết thường: K vua, Q hậu, R xe, B tượng, N mã, P tốt.
 * Nước đi là [từ, đến], phong cấp thì thêm chữ của quân mới: [từ, đến, 'q'].
 * Máy chủ gọi bên đi trước là 'red' và bên đi sau là 'black' như cờ tướng, nên kết quả ở đây cũng dùng hai chữ đó.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChessRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NAMES = { k: 'Vua', q: 'Hậu', r: 'Xe', b: 'Tượng', n: 'Mã', p: 'Tốt' };
  const isWhite = c => c !== '.' && c === c.toUpperCase();
  const sq = s => (8 - s[1]) * 8 + s.charCodeAt(0) - 97;
  const sqName = i => 'abcdefgh'[i % 8] + (8 - (i >> 3));

  // Thế cờ: b bàn cờ, white đến lượt Trắng, castle quyền nhập thành, ep ô có thể bắt tốt qua đường (-1 là không),
  // half số nước liền không ăn quân cũng không đi tốt.
  function fromFen(fen) {
    const [rows, turn, castle, ep, half] = fen.split(' ');
    return {
      b: [...rows.replace(/\//g, '').replace(/\d/g, n => '.'.repeat(n))], white: turn !== 'b',
      castle: !castle || castle === '-' ? '' : castle, ep: !ep || ep === '-' ? -1 : sq(ep), half: +half || 0
    };
  }
  const start = () => fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = [...DIAG, ...LINE];
  const JUMP = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
  const inside = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;

  // Ô này có bị bên byWhite nhắm tới không.
  function attacked(b, i, byWhite) {
    const x = i % 8, y = i >> 3, is = (nx, ny, t) => inside(nx, ny) && b[ny * 8 + nx] === (byWhite ? t.toUpperCase() : t);
    const py = byWhite ? y + 1 : y - 1;
    if (is(x - 1, py, 'p') || is(x + 1, py, 'p')) return true;
    for (const [dx, dy] of JUMP) if (is(x + dx, y + dy, 'n')) return true;
    for (const [dx, dy] of ALL) if (is(x + dx, y + dy, 'k')) return true;
    for (const [dirs, t] of [[DIAG, 'b'], [LINE, 'r']]) {
      for (const [dx, dy] of dirs) {
        let nx = x + dx, ny = y + dy;
        while (inside(nx, ny) && b[ny * 8 + nx] === '.') { nx += dx; ny += dy; }
        if (is(nx, ny, t) || is(nx, ny, 'q')) return true;
      }
    }
    return false;
  }
  const kingAt = (b, white) => b.indexOf(white ? 'K' : 'k');
  const inCheck = (st, white = st.white) => attacked(st.b, kingAt(st.b, white), !white);

  // Đi một nước, trả về thế cờ mới. Không kiểm tra nước đi có hợp lệ không.
  function make(st, [from, to, promo]) {
    const b = st.b.slice(), c = b[from], t = c.toLowerCase(), eat = b[to] !== '.';
    b[to] = c; b[from] = '.';
    let ep = -1, castle = st.castle;
    if (t === 'p') {
      if (to === st.ep && from % 8 !== to % 8) b[to + (st.white ? 8 : -8)] = '.';
      if (Math.abs(to - from) === 16) ep = (from + to) / 2;
      if (to < 8 || to > 55) b[to] = st.white ? (promo || 'q').toUpperCase() : (promo || 'q');
    }
    if (t === 'k' && Math.abs(to - from) === 2) { // nhập thành thì Xe nhảy qua Vua
      const rook = to > from ? to + 1 : to - 2;
      b[(from + to) / 2] = b[rook]; b[rook] = '.';
    }
    for (const [i, k] of [[60, 'KQ'], [4, 'kq'], [63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) {
      if (from === i || to === i) for (const r of k) castle = castle.replace(r, '');
    }
    return { b, white: !st.white, castle, ep, half: eat || t === 'p' ? 0 : st.half + 1 };
  }

  // Mọi nước đi hợp lệ của bên đang đến lượt.
  function legal(st) {
    const { b, white } = st, out = [];
    const add = (from, to, promo) => {
      const mv = promo ? [from, to, promo] : [from, to];
      if (!inCheck(make(st, mv), white)) out.push(mv);
    };
    for (let i = 0; i < 64; i++) {
      const c = b[i];
      if (c === '.' || isWhite(c) !== white) continue;
      const t = c.toLowerCase(), x = i % 8, y = i >> 3;
      const free = (nx, ny) => inside(nx, ny) && (b[ny * 8 + nx] === '.' || isWhite(b[ny * 8 + nx]) !== white);
      if (t === 'p') {
        const d = white ? -1 : 1, last = y + d === 0 || y + d === 7;
        const push = to => { if (last) for (const p of 'qrbn') add(i, to, p); else add(i, to); };
        const one = i + d * 8;
        if (b[one] === '.') {
          push(one);
          if (y === (white ? 6 : 1) && b[one + d * 8] === '.') add(i, one + d * 8);
        }
        for (const dx of [-1, 1]) {
          const to = one + dx;
          if (inside(x + dx, y + d) && (to === st.ep || (b[to] !== '.' && isWhite(b[to]) !== white))) push(to);
        }
      } else if (t === 'n' || t === 'k') {
        for (const [dx, dy] of t === 'n' ? JUMP : ALL) if (free(x + dx, y + dy)) add(i, (y + dy) * 8 + x + dx);
        if (t === 'k' && st.castle && i === (white ? 60 : 4) && !inCheck(st)) {
          const has = k => st.castle.includes(white ? k : k.toLowerCase());
          if (has('K') && b[i + 1] === '.' && b[i + 2] === '.' && !attacked(b, i + 1, !white)) add(i, i + 2);
          if (has('Q') && b[i - 1] === '.' && b[i - 2] === '.' && b[i - 3] === '.' && !attacked(b, i - 1, !white)) add(i, i - 2);
        }
      } else {
        for (const [dx, dy] of t === 'b' ? DIAG : t === 'r' ? LINE : ALL) {
          for (let nx = x + dx, ny = y + dy; free(nx, ny); nx += dx, ny += dy) {
            add(i, ny * 8 + nx);
            if (b[ny * 8 + nx] !== '.') break;
          }
        }
      }
    }
    return out;
  }

  // Hai thế cờ giống nhau khi cùng quân, cùng lượt, cùng quyền nhập thành và cùng khả năng bắt tốt qua đường.
  function key(st) {
    const row = st.white ? 3 : 4, pawn = st.white ? 'P' : 'p'; // Tốt bắt qua đường chỉ có thể đứng ở hai ô cạnh Tốt vừa tiến
    const ep = st.ep >= 0 && [-1, 1].some(d => {
      const x = st.ep % 8 + d, f = row * 8 + x;
      return inside(x, row) && st.b[f] === pawn && !inCheck(make(st, [f, st.ep]), st.white);
    }) ? st.ep : '';
    return st.b.join('') + (st.white ? 'w' : 'b') + st.castle + ep;
  }

  // Không bên nào còn đủ quân để chiếu bí: chỉ còn Vua, Vua thêm một quân nhẹ, hoặc các Tượng đứng cùng màu ô.
  function dead(b) {
    const men = [];
    b.forEach((c, i) => { if (c !== '.' && c.toLowerCase() !== 'k') men.push([c.toLowerCase(), ((i % 8) + (i >> 3)) % 2]); });
    if (men.some(([t]) => 'qrp'.includes(t))) return false;
    return men.length < 2 || men.every(([t, c]) => t === 'b' && c === men[0][1]);
  }
  // Bên này có thể thắng khi đối thủ hết giờ không. Chỉ còn Vua, hoặc Vua với một quân nhẹ, thì ván hòa.
  function canWin(b, white) {
    const men = b.filter(c => c !== '.' && isWhite(c) === white && c.toLowerCase() !== 'k').map(c => c.toLowerCase());
    return men.length > 1 || (men.length === 1 && 'qrp'.includes(men[0]));
  }

  function replay(moves) {
    const all = [start()];
    for (const mv of moves) all.push(make(all[all.length - 1], mv));
    return all;
  }

  // Ván đã xong chưa, xét sau nước cuối cùng. winner là null khi hòa. all là các thế cờ từ đầu ván, do replay trả về.
  const status = moves => statusOf(replay(moves));
  function statusOf(all) {
    const st = all[all.length - 1];
    if (!legal(st).length) return inCheck(st) ? { over: true, winner: st.white ? 'black' : 'red', reason: 'checkmate' } : { over: true, winner: null, reason: 'stalemate' };
    if (dead(st.b)) return { over: true, winner: null, reason: 'material' };
    if (st.half >= 100) return { over: true, winner: null, reason: 'fifty' };
    if (st.half >= 8) {
      const now = key(st), flat = st.b.join('');
      let same = 1;
      for (let i = all.length - 3; i >= all.length - 1 - st.half; i -= 2) if (all[i].b.join('') === flat && key(all[i]) === now) same++;
      if (same >= 3) return { over: true, winner: null, reason: 'threefold' };
    }
    return { over: false };
  }

  // Những ô quân này có thể tới ở lượt sau, dùng để đặt trước nước đi khi chưa tới lượt. Không xét quân cản, vì bàn cờ còn thay đổi.
  function aims(st, i) {
    const c = st.b[i], white = isWhite(c), t = c.toLowerCase(), x = i % 8, y = i >> 3, out = [];
    const add = (nx, ny) => { if (inside(nx, ny)) out.push([i, ny * 8 + nx]); };
    if (t === 'p') {
      const d = white ? -1 : 1, last = y + d === 0 || y + d === 7;
      for (const dx of [-1, 0, 1]) add(x + dx, y + d);
      if (y === (white ? 6 : 1)) add(x, y + 2 * d);
      return last ? out.map(m => [...m, 'q']) : out; // đặt trước nước phong cấp thì luôn phong Hậu
    }
    if (t === 'n' || t === 'k') for (const [dx, dy] of t === 'n' ? JUMP : ALL) add(x + dx, y + dy);
    else for (const [dx, dy] of t === 'b' ? DIAG : t === 'r' ? LINE : ALL) for (let k = 1; k < 8; k++) add(x + dx * k, y + dy * k);
    if (t === 'k') for (const [k, to] of [['K', i + 2], ['Q', i - 2]]) if (st.castle.includes(white ? k : k.toLowerCase())) out.push([i, to]);
    return out;
  }

  // Bản ghi ván cờ theo chuẩn PGN, dán được vào các trang cờ khác. tags là các dòng đầu, result là 1-0, 0-1 hoặc 1/2-1/2.
  function pgn(moves, tags, result) {
    const all = replay(moves), clean = s => String(s).replace(/[\\"]/g, '\\$&');
    const words = [...moves.map((mv, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + san(all[i], mv)), result];
    const lines = [''];
    for (const w of words) {
      const at = lines.length - 1;
      if (lines[at] && lines[at].length + w.length > 78) lines.push(w); else lines[at] += (lines[at] ? ' ' : '') + w;
    }
    return Object.entries({ ...tags, Result: result }).map(([k, v]) => `[${k} "${clean(v)}"]`).join('\n') + '\n\n' + lines.join('\n') + '\n';
  }

  // Ký hiệu nước đi quốc tế, ví dụ Nf3, exd5, O-O, e8=Q#.
  function san(st, mv) {
    const [from, to, promo] = mv, c = st.b[from], t = c.toLowerCase(), eat = st.b[to] !== '.' || (t === 'p' && from % 8 !== to % 8);
    const after = make(st, mv), mark = inCheck(after) ? (legal(after).length ? '+' : '#') : '';
    if (t === 'k' && Math.abs(to - from) === 2) return (to > from ? 'O-O' : 'O-O-O') + mark;
    if (t === 'p') return (eat ? sqName(from)[0] + 'x' : '') + sqName(to) + (promo ? '=' + promo.toUpperCase() : '') + mark;
    const twins = legal(st).filter(([f, d]) => d === to && f !== from && st.b[f] === c).map(([f]) => f);
    const file = twins.some(f => f % 8 === from % 8), rank = twins.some(f => f >> 3 === from >> 3);
    const who = !twins.length ? '' : !file ? sqName(from)[0] : !rank ? sqName(from)[1] : sqName(from);
    return t.toUpperCase() + who + (eat ? 'x' : '') + sqName(to) + mark;
  }
  // Đọc ký hiệu trên thành nước đi, dùng cho sách khai cuộc và phép thử.
  function read(st, text) {
    const bare = s => s.replace(/[+#]/g, '');
    return legal(st).find(mv => bare(san(st, mv)) === bare(text)) || null;
  }

  // Tên nước đi bằng tiếng Việt cho người dùng trình đọc màn hình và lời nhắc khi rê chuột.
  function moveName(st, mv) {
    const [from, to, promo] = mv, t = st.b[from].toLowerCase();
    if (t === 'k' && Math.abs(to - from) === 2) return to > from ? 'Nhập thành cánh Vua' : 'Nhập thành cánh Hậu';
    const eat = st.b[to] !== '.' ? st.b[to].toLowerCase() : t === 'p' && from % 8 !== to % 8 ? 'p' : '';
    return `${NAMES[t]} ${sqName(from)} ${eat ? 'ăn ' + NAMES[eat] + ' ' : 'đi '}${sqName(to)}${promo ? ', phong ' + NAMES[promo] : ''}`;
  }

  // Khai cuộc quen thuộc: tên và các nước đầu. Trang dùng để hiện tên khai cuộc, máy dùng để đi vài nước đầu cho tự nhiên.
  const OPENINGS = [
    ['Khai cuộc Tốt Vua', 'e4'], ['Khai cuộc Tốt Hậu', 'd4'], ['Khai cuộc Anh', 'c4'], ['Khai cuộc Réti', 'Nf3'],
    ['Khai cuộc mở', 'e4 e5'], ['Khai cuộc Mã Vua', 'e4 e5 Nf3'], ['Khai cuộc Ý', 'e4 e5 Nf3 Nc6 Bc4'],
    ['Khai cuộc Ý, Giuoco Piano', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O'], ['Khai cuộc Ý, biến Trung tâm', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+'],
    ['Gambit Evans', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4'], ['Phòng thủ Hai Mã', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O'],
    ['Khai cuộc Tây Ban Nha', 'e4 e5 Nf3 Nc6 Bb5'], ['Tây Ban Nha, phòng thủ Morphy', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O'],
    ['Tây Ban Nha, phòng thủ Berlin', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6'], ['Khai cuộc Scotland', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6'],
    ['Khai cuộc Bốn Mã', 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4'], ['Phòng thủ Petrov', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5'],
    ['Phòng thủ Philidor', 'e4 e5 Nf3 d6 d4 exd4'], ['Khai cuộc Vienna', 'e4 e5 Nc3 Nf6 Bc4 Nc6'], ['Gambit Vua', 'e4 e5 f4 exf4 Nf3 g5'],
    ['Phòng thủ Sicilia', 'e4 c5'], ['Sicilia, biến Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5'],
    ['Sicilia, biến Con Rồng', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O'], ['Sicilia, biến Cổ điển', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6'],
    ['Sicilia, biến Taimanov', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6'], ['Sicilia, biến Alapin', 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4'],
    ['Phòng thủ Pháp', 'e4 e6 d4 d5'], ['Pháp, biến Tiến', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6'], ['Pháp, biến Cổ điển', 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7'],
    ['Phòng thủ Caro-Kann', 'e4 c6 d4 d5'], ['Caro-Kann, biến Cổ điển', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6'], ['Caro-Kann, biến Tiến', 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2'],
    ['Phòng thủ Scandinavia', 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3'], ['Phòng thủ Pirc', 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O'],
    ['Phòng thủ Hiện đại', 'e4 g6 d4 Bg7'], ['Phòng thủ Alekhine', 'e4 Nf6 e5 Nd5 d4 d6'],
    ['Gambit Hậu', 'd4 d5 c4'], ['Gambit Hậu từ chối', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3'], ['Gambit Hậu nhận', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5'],
    ['Phòng thủ Slav', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5'], ['Hệ thống London', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2'], ['Hệ thống London', 'd4 Nf6 Bf4 e6 e3 c5'],
    ['Phòng thủ Ấn Độ', 'd4 Nf6'], ['Phòng thủ Ấn Độ cổ Vua', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5'], ['Phòng thủ Nimzo-Ấn Độ', 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5'],
    ['Phòng thủ Ấn Độ cánh Hậu', 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6'], ['Khai cuộc Catalan', 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O'],
    ['Phòng thủ Grünfeld', 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7'], ['Phòng thủ Benoni', 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6'], ['Phòng thủ Hà Lan', 'd4 f5 g3 Nf6 Bg2 e6'],
    ['Khai cuộc Anh, biến Đối xứng', 'c4 c5 Nf3 Nf6 Nc3 Nc6'], ['Khai cuộc Anh, Sicilia đảo', 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5'], ['Khai cuộc Réti', 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7']
  ].map(([name, line]) => {
    let st = start();
    const moves = line.split(' ').map(s => { const mv = read(st, s); if (!mv) throw new Error(`Sai khai cuộc ${name}: ${s}`); st = make(st, mv); return mv; });
    return { name, moves };
  });
  // Tên khai cuộc của ván: dòng dài nhất trùng với các nước đã đi.
  const sameMove = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1] && (a[2] || '') === (b[2] || '');
  function openingOf(moves) {
    let best = null, at = 0;
    for (const o of OPENINGS) {
      let n = 0;
      while (n < o.moves.length && sameMove(moves[n], o.moves[n])) n++;
      // Đã đi qua điểm rẽ nhánh cuối cùng của dòng này thì mới gọi tên dòng này.
      const need = o.need || (o.need = needOf(o));
      if (n >= need && need > at) { best = o.name; at = need; }
    }
    return best;
  }
  // Số nước tối thiểu để biết chắc đang ở dòng này mà không phải một dòng khác.
  function needOf(o) {
    let need = 1;
    for (const x of OPENINGS) {
      if (x === o || x.name === o.name) continue;
      let n = 0;
      while (n < o.moves.length && n < x.moves.length && sameMove(x.moves[n], o.moves[n])) n++;
      need = Math.max(need, Math.min(o.moves.length, n + 1));
    }
    return need;
  }

  // Hòa ở ván xếp hạng: cùng hạng thì điểm giữ nguyên. Lệch hạng thì người hạng thấp được cộng, người hạng cao bị trừ, mỗi hạng 5 điểm, nhiều nhất 15.
  const drawSwing = gap => Math.max(-15, Math.min(15, gap * 5));

  // 10 danh hiệu của cờ vua, mỗi hạng 100 điểm như cờ tướng. Đặt theo bậc thang của cờ vua thật: cấp 3 đến cấp 1, rồi các bậc kiện tướng.
  const RANKS = [
    ['Tập Sự', 'Beginner'], ['Nghiệp Dư', 'Amateur'], ['Kỳ Thủ Cấp 3', 'Class C'], ['Kỳ Thủ Cấp 2', 'Class B'], ['Kỳ Thủ Cấp 1', 'Class A'],
    ['Dự Bị Kiện Tướng', 'Candidate Master'], ['Kiện Tướng', 'National Master'], ['Kiện Tướng Quốc Tế', 'International Master'], ['Đại Kiện Tướng', 'Grandmaster'], ['Vua Cờ', 'World Champion']
  ];

  return { RANKS, NAMES, OPENINGS, isWhite, sq, sqName, fromFen, start, attacked, inCheck, make, legal, key, dead, canWin, replay, status, statusOf, aims, pgn, san, read, moveName, openingOf, sameMove, drawSwing };
});
