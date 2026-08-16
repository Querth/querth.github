/*
 * Minimal ZIP writer — "store" mode only (no compression).
 *
 * Why write this instead of using a library like JSZip?
 * JPEG, PNG and WebP are ALREADY compressed. Running them through zip's
 * deflate saves maybe 1-2% and costs us a 100kb dependency. Storing them
 * raw is just as good here, and it keeps this tool a single folder of
 * plain files with nothing to install and nothing to load from the internet.
 *
 * ZIP format reference: PKWARE APPNOTE.TXT sections 4.3.7 / 4.3.12 / 4.3.16
 */
(function () {
  'use strict';

  // Lookup table for CRC-32, which every ZIP entry needs as a checksum.
  // Built once when the page loads.
  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var bit = 0; bit < 8; bit++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  // ZIP stores timestamps in the old MS-DOS packed format.
  function dosTime(date) {
    return (
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      (Math.floor(date.getSeconds() / 2))
    );
  }

  function dosDate(date) {
    return (
      ((date.getFullYear() - 1980) << 9) |
      ((date.getMonth() + 1) << 5) |
      date.getDate()
    );
  }

  /**
   * Build a .zip file.
   * @param {Array<{name: string, blob: Blob}>} entries
   * @returns {Promise<Blob>} the finished archive
   */
  async function create(entries) {
    var encoder = new TextEncoder();
    var now = new Date();
    var time = dosTime(now);
    var date = dosDate(now);

    var prepared = [];
    for (var i = 0; i < entries.length; i++) {
      var buffer = await entries[i].blob.arrayBuffer();
      var bytes = new Uint8Array(buffer);
      prepared.push({
        nameBytes: encoder.encode(entries[i].name),
        bytes: bytes,
        crc: crc32(bytes)
      });
    }

    var parts = [];        // pieces of the final file, in order
    var central = [];      // central-directory records, written at the end
    var offset = 0;        // byte position of the next local header

    for (var j = 0; j < prepared.length; j++) {
      var entry = prepared[j];
      var size = entry.bytes.length;
      var nameLen = entry.nameBytes.length;

      // --- Local file header (30 bytes + filename) ---
      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); // signature "PK\3\4"
      local.setUint16(4, 20, true);         // version needed to extract (2.0)
      local.setUint16(6, 0, true);          // general purpose flags
      local.setUint16(8, 0, true);          // method 0 = stored
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, entry.crc, true);
      local.setUint32(18, size, true);      // compressed size
      local.setUint32(22, size, true);      // uncompressed size (same, stored)
      local.setUint16(26, nameLen, true);
      local.setUint16(28, 0, true);         // extra field length

      parts.push(new Uint8Array(local.buffer), entry.nameBytes, entry.bytes);

      // --- Central directory record (46 bytes + filename) ---
      var dir = new DataView(new ArrayBuffer(46));
      dir.setUint32(0, 0x02014b50, true);   // signature "PK\1\2"
      dir.setUint16(4, 20, true);           // version made by
      dir.setUint16(6, 20, true);           // version needed
      dir.setUint16(8, 0, true);
      dir.setUint16(10, 0, true);
      dir.setUint16(12, time, true);
      dir.setUint16(14, date, true);
      dir.setUint32(16, entry.crc, true);
      dir.setUint32(20, size, true);
      dir.setUint32(24, size, true);
      dir.setUint16(28, nameLen, true);
      dir.setUint16(30, 0, true);           // extra length
      dir.setUint16(32, 0, true);           // comment length
      dir.setUint16(34, 0, true);           // disk number
      dir.setUint16(36, 0, true);           // internal attributes
      dir.setUint32(38, 0, true);           // external attributes
      dir.setUint32(42, offset, true);      // where the local header lives

      central.push(new Uint8Array(dir.buffer), entry.nameBytes);

      offset += 30 + nameLen + size;
    }

    // Measure the central directory so the end record can point at it.
    var centralSize = 0;
    for (var k = 0; k < central.length; k++) centralSize += central[k].length;

    // --- End of central directory (22 bytes) ---
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);     // signature "PK\5\6"
    end.setUint16(4, 0, true);              // this disk number
    end.setUint16(6, 0, true);              // disk with central directory
    end.setUint16(8, prepared.length, true);
    end.setUint16(10, prepared.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);        // central directory offset
    end.setUint16(20, 0, true);             // archive comment length

    return new Blob(
      parts.concat(central, [new Uint8Array(end.buffer)]),
      { type: 'application/zip' }
    );
  }

  window.MiniZip = { create: create };
})();
