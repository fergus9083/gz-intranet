/*
 * crypto.js — 密码生成器算法层（旧版花密 / 闪星花密 v2）
 *
 * 设计约束：
 * - 无 DOM/浏览器页面对象依赖，可被 Node 直接 require 载入执行。
 * - 不发起任何网络请求，不依赖任何外部库或 CDN。
 * - 旧版内联纯 JS 的 HMAC-MD5（Web Crypto 不支持 MD5）；
 *   新版内联纯 JS 的 HMAC-SHA256（不依赖 Web Crypto，HTTP 非安全上下文也能用）。
 * - 对外暴露全局对象 PasswordCrypto。
 *
 * 算法出处：闪闪的星 / 闪星空间，CC BY-NC 3.0。
 * 原作者声明：成品效果（含安全性）没有保证，请谨慎使用。
 */
(function (root) {
  'use strict';

  /* =========================================================
   * 通用：UTF-8 编码 / 十六进制 / Base64（全部纯 JS 实现）
   * ========================================================= */

  // 将字符串编码为 UTF-8 字节数组（支持中文等代理对字符）。
  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff) {
        var c2 = str.charCodeAt(i + 1);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        i++;
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function utf8Array(str) {
    return new Uint8Array(utf8Bytes(str));
  }

  function bytesToHex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) {
      s += ('0' + (bytes[i] & 0xff).toString(16)).slice(-2);
    }
    return s;
  }

  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  // 对字节数组做标准 Base64 编码（含 '=' 填充）。
  function base64Encode(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var b0 = bytes[i];
      var b1 = i + 1 < bytes.length ? bytes[i + 1] : -1;
      var b2 = i + 2 < bytes.length ? bytes[i + 2] : -1;
      out += B64[b0 >> 2];
      out += B64[((b0 & 0x03) << 4) | (b1 >= 0 ? (b1 >> 4) : 0)];
      out += b1 >= 0 ? B64[((b1 & 0x0f) << 2) | (b2 >= 0 ? (b2 >> 6) : 0)] : '=';
      out += b2 >= 0 ? B64[b2 & 0x3f] : '=';
    }
    return out;
  }

  /* =========================================================
   * 旧版：内联纯 JS 的 MD5 与 HMAC-MD5
   * ========================================================= */

  var MD5_S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
  ];
  var MD5_K = [];
  for (var ki = 0; ki < 64; ki++) {
    MD5_K.push(Math.floor(Math.abs(Math.sin(ki + 1)) * 0x100000000) >>> 0);
  }

  function rol32(x, n) {
    return ((x << n) | (x >>> (32 - n))) >>> 0;
  }

  // 计算字节数组的 MD5，返回 16 字节数组。
  function md5Bytes(bytes) {
    var bitLen = bytes.length * 8;
    var padded = bytes.slice();
    padded.push(0x80);
    while (padded.length % 64 !== 56) padded.push(0);
    var low = bitLen >>> 0;
    var high = Math.floor(bitLen / 0x100000000) >>> 0;
    padded.push(
      low & 0xff, (low >>> 8) & 0xff, (low >>> 16) & 0xff, (low >>> 24) & 0xff,
      high & 0xff, (high >>> 8) & 0xff, (high >>> 16) & 0xff, (high >>> 24) & 0xff
    );

    var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;

    for (var off = 0; off < padded.length; off += 64) {
      var M = [];
      for (var j = 0; j < 16; j++) {
        M.push((
          padded[off + j * 4] |
          (padded[off + j * 4 + 1] << 8) |
          (padded[off + j * 4 + 2] << 16) |
          (padded[off + j * 4 + 3] << 24)
        ) >>> 0);
      }
      var A = a0, B = b0, C = c0, D = d0;
      for (var i = 0; i < 64; i++) {
        var F, g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) % 16;
        }
        F = (F + A + MD5_K[i] + M[g]) >>> 0;
        A = D;
        D = C;
        C = B;
        B = (B + rol32(F, MD5_S[i])) >>> 0;
      }
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }

    var words = [a0, b0, c0, d0];
    var digest = [];
    for (var w = 0; w < 4; w++) {
      for (var b = 0; b < 4; b++) digest.push((words[w] >>> (8 * b)) & 0xff);
    }
    return digest;
  }

  // HMAC-MD5：key = 区分代号，message = 记忆密码；输出小写 hex 字符串。
  function hmacMd5Hex(keyStr, msgStr) {
    var blockSize = 64;
    var key = utf8Bytes(keyStr);
    if (key.length > blockSize) key = md5Bytes(key);
    while (key.length < blockSize) key.push(0);

    var ipad = [], opad = [];
    for (var i = 0; i < blockSize; i++) {
      ipad.push(key[i] ^ 0x36);
      opad.push(key[i] ^ 0x5c);
    }

    var msg = utf8Bytes(msgStr);
    var inner = ipad.concat(msg);
    var innerHash = md5Bytes(inner);
    var outer = opad.concat(innerHash);
    return bytesToHex(md5Bytes(outer));
  }

  // 旧版（原版花密）：HMAC-MD5 三步派生 + 大小写规则 + 短密码 K 修正。
  function generateOld(memory, key, N) {
    var md5one = hmacMd5Hex(key, memory);            // key=区分代号, message=记忆密码
    var md5two = hmacMd5Hex('snow', md5one);          // 以第一步 hex 串为 message
    var md5three = hmacMd5Hex('kise', md5one);        // 以第一步 hex 串为 message

    var str = '01279abe';
    var source = md5two.split('');
    var rule = md5three.split('');
    for (var i = 0; i <= 31; i++) {
      // isNaN 对字母为真、对数字为假；rule[i] 属于 "01279abe" 时转大写。
      if (isNaN(source[i]) && str.search(rule[i]) !== -1) {
        source[i] = source[i].toUpperCase();
      }
    }
    var code32 = source.join('');

    if (N <= 16 && !isNaN(code32[0])) {
      // 短密码且首位为数字：用 K 替换首位后取前 N 位。
      return 'K' + code32.slice(1, N);
    }
    // 扩展长度（N > 16）直接取前 N 位，不做 K 修正。
    return code32.slice(0, N);
  }

  /* =========================================================
   * 新版：内联纯 JS 的 SHA-256 与 HMAC-SHA256
   * （不依赖 Web Crypto，因此 HTTP 非安全上下文也能工作）
   * ========================================================= */

  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr32(x, n) {
    return ((x >>> n) | (x << (32 - n))) >>> 0;
  }

  // 计算字节数组的 SHA-256，返回 32 字节数组。
  function sha256Bytes(bytes) {
    var bitLen = bytes.length * 8;
    var padded = [];
    for (var p = 0; p < bytes.length; p++) padded.push(bytes[p] & 0xff);
    padded.push(0x80);
    while (padded.length % 64 !== 56) padded.push(0);
    var high = Math.floor(bitLen / 0x100000000);
    var low = bitLen >>> 0;
    padded.push(
      (high >>> 24) & 0xff, (high >>> 16) & 0xff, (high >>> 8) & 0xff, high & 0xff,
      (low >>> 24) & 0xff, (low >>> 16) & 0xff, (low >>> 8) & 0xff, low & 0xff
    );

    var H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    var w = new Array(64);
    for (var off = 0; off < padded.length; off += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = (
          (padded[off + i * 4] << 24) |
          (padded[off + i * 4 + 1] << 16) |
          (padded[off + i * 4 + 2] << 8) |
          padded[off + i * 4 + 3]
        ) >>> 0;
      }
      for (i = 16; i < 64; i++) {
        var s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      var a = H[0], b = H[1], c = H[2], d = H[3];
      var e = H[4], f = H[5], g = H[6], h = H[7];

      for (i = 0; i < 64; i++) {
        var S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        var S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + t1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (t1 + t2) >>> 0;
      }

      H[0] = (H[0] + a) >>> 0;
      H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0;
      H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0;
      H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0;
      H[7] = (H[7] + h) >>> 0;
    }

    var digest = [];
    for (var k = 0; k < 8; k++) {
      digest.push(
        (H[k] >>> 24) & 0xff, (H[k] >>> 16) & 0xff, (H[k] >>> 8) & 0xff, H[k] & 0xff
      );
    }
    return digest;
  }

  // HMAC-SHA256：keys/messages 为字节数组，返回 32 字节数组。
  function hmacSha256Bytes(keyBytes, msgBytes) {
    var blockSize = 64;
    var key = [];
    for (var i = 0; i < keyBytes.length; i++) key.push(keyBytes[i] & 0xff);
    if (key.length > blockSize) key = sha256Bytes(key);
    while (key.length < blockSize) key.push(0);

    var ipad = [], opad = [];
    for (i = 0; i < blockSize; i++) {
      ipad.push(key[i] ^ 0x36);
      opad.push(key[i] ^ 0x5c);
    }
    // msgBytes 可能是 Uint8Array；Array.concat 不会展开它，先转成普通数组。
    var msg = [];
    for (i = 0; i < msgBytes.length; i++) msg.push(msgBytes[i] & 0xff);

    var innerHash = sha256Bytes(ipad.concat(msg));
    return sha256Bytes(opad.concat(innerHash));
  }

  // 新版（闪星花密 v2）：两次 HMAC-SHA256 + Base64 + 首位符号映射。
  function generateNew(memory, key, N) {
    // 第一步：HMAC-SHA256(key=区分代号, message=UTF8(记忆密码))，结果先转成 hex 字符串。
    var h1hex = bytesToHex(hmacSha256Bytes(utf8Array(key), utf8Array(memory)));
    // 第二步：以 hex 串为 message、'ShansingPv2' 为 key 做第二次 HMAC-SHA256。
    var h2 = hmacSha256Bytes(utf8Array('ShansingPv2'), utf8Array(h1hex));

    var byteLen = Math.ceil(3 * N / 4);
    var b64 = base64Encode(h2.slice(0, byteLen));
    var code = b64.slice(0, N);                     // 严格 N 个字符

    var symbol = "!@#$%!@#$%!@#$%!@#$%!@#$%!@#$%!@#$%";
    var head = code.charCodeAt(0);
    if (head >= 65 && head <= 90) head = symbol[head - 65];       // A-Z
    else if (head >= 97 && head <= 122) head = symbol[head - 97]; // a-z
    else if (head >= 48 && head <= 57) head = symbol[head - 47];  // 0-9（历史偏移 -47）
    else if (head === 43) head = symbol[3];                       // '+'
    else if (head === 47) head = symbol[4];                       // '/'

    // 其余字符执行 '+'→'/'、'/'→'\\'，最终长度仍为 N。
    return head + code.slice(1).replace(/\+/g, '/').replace(/\//g, '\\');
  }

  /* =========================================================
   * 对外暴露
   * ========================================================= */
  var PasswordCrypto = {
    generateOld: generateOld,
    generateNew: generateNew
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = PasswordCrypto;
  }
  root.PasswordCrypto = PasswordCrypto;
})(typeof globalThis !== 'undefined' ? globalThis : this);
