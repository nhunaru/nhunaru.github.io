/*
 * Luật cờ tướng dùng chung cho trình duyệt và máy chủ.
 * Bàn cờ: mảng 90 ô, chỉ số = y*9 + x, y = 0 là hàng trên (bên Đen), y = 9 là hàng dưới (bên Đỏ).
 * Quân Đỏ viết hoa, quân Đen viết thường: K/k tướng, A/a sĩ, B/b tượng, N/n mã, R/r xe, C/c pháo, P/p tốt.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.XQRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const START = [
    'rnbakabnr',
    '.........',
    '.c.....c.',
    'p.p.p.p.p',
    '.........',
    '.........',
    'P.P.P.P.P',
    '.C.....C.',
    '.........',
    'RNBAKABNR'
  ];

  const initialBoard = () => START.join('').split('');
  const isRed = c => c !== '.' && c === c.toUpperCase();
  const inBoard = (x, y) => x >= 0 && x < 9 && y >= 0 && y < 10;

  // Các nước đi theo luật, chưa kiểm tra việc có để tướng bị chiếu hay không.
  function pseudoMoves(b, from) {
    const p = b[from];
    if (!p || p === '.') return [];
    const red = isRed(p);
    const t = p.toLowerCase();
    const x = from % 9;
    const y = (from - x) / 9;
    const out = [];

    const push = (nx, ny) => {
      if (!inBoard(nx, ny)) return;
      const q = b[ny * 9 + nx];
      if (q === '.' || isRed(q) !== red) out.push(ny * 9 + nx);
    };
    const inPalace = (nx, ny) => nx >= 3 && nx <= 5 && (red ? ny >= 7 : ny <= 2);

    switch (t) {
      case 'k':
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inPalace(x + dx, y + dy)) push(x + dx, y + dy);
        break;
      case 'a':
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (inPalace(x + dx, y + dy)) push(x + dx, y + dy);
        break;
      case 'b':
        for (const [dx, dy] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
          const nx = x + dx, ny = y + dy;
          const ex = x + dx / 2, ey = y + dy / 2;
          const onOwnSide = red ? ny >= 5 : ny <= 4;
          if (onOwnSide && inBoard(nx, ny) && b[ey * 9 + ex] === '.') push(nx, ny);
        }
        break;
      case 'n':
        for (const [dx, dy] of [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]]) {
          const lx = x + (Math.abs(dx) === 2 ? Math.sign(dx) : 0);
          const ly = y + (Math.abs(dy) === 2 ? Math.sign(dy) : 0);
          if (inBoard(lx, ly) && b[ly * 9 + lx] === '.') push(x + dx, y + dy);
        }
        break;
      case 'r':
      case 'c':
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let nx = x + dx, ny = y + dy, screen = false;
          while (inBoard(nx, ny)) {
            const q = b[ny * 9 + nx];
            if (t === 'r') {
              if (q === '.') out.push(ny * 9 + nx);
              else { if (isRed(q) !== red) out.push(ny * 9 + nx); break; }
            } else {
              if (!screen) {
                if (q === '.') out.push(ny * 9 + nx);
                else screen = true;
              } else if (q !== '.') {
                if (isRed(q) !== red) out.push(ny * 9 + nx);
                break;
              }
            }
            nx += dx; ny += dy;
          }
        }
        break;
      case 'p': {
        const forward = red ? -1 : 1;
        push(x, y + forward);
        const crossed = red ? y <= 4 : y >= 5;
        if (crossed) { push(x + 1, y); push(x - 1, y); }
        break;
      }
    }
    return out;
  }

  const findKing = (b, red) => b.indexOf(red ? 'K' : 'k');

  // Hai tướng nhìn thẳng nhau khi không có quân nào ở giữa.
  function kingsFace(b) {
    const r = findKing(b, true), k = findKing(b, false);
    if (r < 0 || k < 0 || r % 9 !== k % 9) return false;
    const lo = Math.min(r, k), hi = Math.max(r, k);
    for (let i = lo + 9; i < hi; i += 9) if (b[i] !== '.') return false;
    return true;
  }

  function isAttacked(b, sq, byRed) {
    for (let i = 0; i < 90; i++) {
      const q = b[i];
      if (q === '.' || isRed(q) !== byRed) continue;
      if (pseudoMoves(b, i).includes(sq)) return true;
    }
    return false;
  }

  function inCheck(b, red) {
    const k = findKing(b, red);
    return k < 0 || isAttacked(b, k, !red);
  }

  function makeMove(b, from, to) {
    const nb = b.slice();
    nb[to] = nb[from];
    nb[from] = '.';
    return nb;
  }

  // Danh sách nước đi hợp lệ của bên red, dạng [từ, đến].
  function legalMoves(b, red) {
    const res = [];
    for (let i = 0; i < 90; i++) {
      const q = b[i];
      if (q === '.' || isRed(q) !== red) continue;
      for (const t of pseudoMoves(b, i)) {
        const nb = makeMove(b, i, t);
        if (!kingsFace(nb) && !inCheck(nb, red)) res.push([i, t]);
      }
    }
    return res;
  }

  // Trả về kết quả nếu bên đang đi không còn nước hợp lệ.
  function status(b, red) {
    if (legalMoves(b, red).length > 0) return { over: false };
    const checked = inCheck(b, red);
    return { over: true, winner: red ? 'black' : 'red', reason: checked ? 'checkmate' : 'stalemate' };
  }

  // Xếp hạng. Điểm lưu là tổng cộng dồn: cứ 100 điểm là một hạng, nên cộng quá 100 thì lên hạng, trừ quá 0 thì rớt hạng.
  const RANKS = [
    ['Đồng', 'Quân Tốt'], ['Bạc', 'Chiến Binh'], ['Vàng', 'Kỳ Sĩ'], ['Bạch Kim', 'Kỳ Sư'], ['Ngọc Lục Bảo', 'Kỳ Tướng'],
    ['Kim Cương', 'Kỳ Vương'], ['Cao Thủ', 'Tông Sư'], ['Đại Cao Thủ', 'Đại Tông Sư'], ['Huyền Thoại', 'Kỳ Thánh'], ['Vô Song', 'Thiên Hạ Đệ Nhất']
  ];
  const rankOf = points => Math.min(RANKS.length - 1, Math.floor(points / 100));

  // Số điểm người thắng được cộng, cũng là số điểm người thua bị trừ. Cùng hạng là 20, mỗi hạng chênh lệch là 5 điểm:
  // hạng cao thắng thì được ít hơn (ít nhất 5), hạng thấp thắng thì được nhiều hơn (nhiều nhất 35).
  const swing = (winnerPoints, loserPoints) => Math.max(5, Math.min(35, 20 - 5 * (rankOf(winnerPoints) - rankOf(loserPoints))));

  // Thời gian của trận ghép nhanh: số phút mỗi bên, số giây cộng sau mỗi nước.
  const QUICK = { ranked: [30, 10], casual: [10, 5] };

  // Xin tạm dừng giữa ván (đi vệ sinh, nghe điện thoại): tối đa bấy nhiêu phút rồi ván tự chạy tiếp. Đánh với máy thì không giới hạn.
  const REST = 10;

  // Đánh với máy: thắng máy khó mà không đi lại lần nào thì được cộng prize điểm, mỗi hồ sơ mỗi ngày tối đa daily ván. Thua không bị trừ.
  // time: số phút mỗi bên và số giây cộng sau mỗi nước.
  // undos là số lần được đi lại trong mỗi ván với máy khó; máy dễ và trung bình thì không giới hạn.
  const BOT = { names: { easy: 'dễ', medium: 'trung bình', hard: 'khó' }, prize: 25, daily: 5, undos: 3, time: { easy: [20, 10], medium: [20, 10], hard: [30, 10] } };

  const NAMES = { k: 'Tướng', a: 'Sĩ', b: 'Tượng', n: 'Mã', r: 'Xe', c: 'Pháo', p: 'Tốt' };

  // Tên nước đi kiểu Việt Nam, ví dụ "Pháo 2 bình 5". Cột đếm từ 1 đến 9, từ tay phải của bên đi quân.
  function moveName(b, from, to) {
    const c = b[from], red = isRed(c), t = c.toLowerCase();
    const x = from % 9, y = (from - x) / 9, nx = to % 9, ny = (to - nx) / 9;
    const col = v => (red ? 9 - v : v + 1);
    const ahead = red ? y - ny : ny - y;
    // Hai quân giống nhau đứng cùng cột thì gọi là trước, sau. Sĩ và Tượng nhìn hướng đi là biết nên không cần.
    const same = [];
    if (t !== 'a' && t !== 'b') for (let r = 0; r < 10; r++) if (b[r * 9 + x] === c) same.push(r);
    if (!red) same.reverse();
    const at = same.indexOf(y);
    const who = same.length < 2 ? col(x) : at === 0 ? 'trước' : at === same.length - 1 ? 'sau' : 'giữa';
    const straight = 'krcp'.includes(t);
    const step = !ahead ? `bình ${col(nx)}` : `${ahead > 0 ? 'tấn' : 'thoái'} ${straight ? Math.abs(ahead) : col(nx)}`;
    return `${NAMES[t]} ${who} ${step}`;
  }

  // Biểu cảm bấm nhanh trong ván. Người xem chỉ gửi được những hình này, không gõ chữ được.
  const EMOJI = ['👍', '👏', '😂', '😮', '😎', '🤔', '😭', '😡', '🙏', '❤️'];

  // Ảnh đại diện có sẵn cho người không muốn tải ảnh lên, hình nằm ở assets/ava*.webp.
  const AVATARS = {
    chuot: 'Chuột', trau: 'Trâu', ho: 'Hổ', meo: 'Mèo', rong: 'Rồng', ran: 'Rắn',
    ngua: 'Ngựa', de: 'Dê', khi: 'Khỉ', ga: 'Gà', cho: 'Chó', heo: 'Heo'
  };

  return { START, NAMES, EMOJI, AVATARS, moveName, initialBoard, isRed, pseudoMoves, legalMoves, makeMove, inCheck, kingsFace, status, RANKS, rankOf, swing, REST, QUICK, BOT };
});
