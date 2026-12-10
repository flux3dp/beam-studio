// customSign.js
const { exec, execFileSync, spawnSync } = require('child_process');
const { X509Certificate } = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Offset of the certificate table entry (data directory 4: file offset, size) in a PE header
const certificateTableEntry = (header) => {
  const optionalHeader = header.readUInt32LE(0x3c) + 24;
  const isPe32Plus = header.readUInt16LE(optionalHeader) === 0x20b;

  return optionalHeader + (isPe32Plus ? 112 : 96) + 4 * 8;
};

// True when the PE file has a non-empty certificate table (data directory 4). Cheap first pass:
// most unsigned files fail here without spawning signtool. .pyd files are PE dlls too.
const hasCertificateTable = (filePath) => {
  const header = Buffer.alloc(4096);
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fd, header, 0, header.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  return header.readUInt32LE(certificateTableEntry(header) + 4) > 0;
};

// windows-latest has the Windows SDK but not on PATH; take the newest versioned signtool
const findSignTool = () => {
  const sdkBin = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  const candidates = fs.existsSync(sdkBin)
    ? fs
        .readdirSync(sdkBin)
        .filter((dir) => dir.startsWith('10.'))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((dir) => path.join(sdkBin, dir, 'x64', 'signtool.exe'))
    : [];

  return candidates.reverse().find((candidate) => fs.existsSync(candidate)) || 'signtool';
};

let signTool;

// Digest signing: hash locally, send only the digest to the server, embed the signature locally.
// code-sign-server treats a .dig upload as a digest: it runs `ScSignTool.exe -pin <pin> sign /a /ds <file>.dig`
// and replies with <file>.dig.signed. /d /du /fd belong to the signed attributes, so they go into /dg.
// Transfers a few hundred bytes per file instead of uploading and downloading the whole file.
// WIN_CODESIGN_CERT is the base64 public .cer of the token's certificate. Replace it whenever the certificate
// is renewed (export with test-digest-sign.bat on the sign server); a stale one fails the verify below.
let certPath;
let isEcKey;

const derLength = (n) => {
  if (n < 0x80) return [n];
  const bytes = [];
  for (let rest = n; rest > 0; rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);

  return [0x80 | bytes.length, ...bytes];
};

const readTlv = (buf, start) => {
  const first = buf[start + 1];
  const lengthBytes = first & 0x80 ? first & 0x7f : 0;
  let length = lengthBytes ? 0 : first;
  for (let i = 0; i < lengthBytes; i += 1) length = length * 256 + buf[start + 2 + i];
  const contentStart = start + 2 + lengthBytes;

  return { contentStart, end: contentStart + length, start, tag: buf[start] };
};

const readChildren = (buf, node) => {
  const children = [];
  for (let at = node.contentStart; at < node.end; at = children.at(-1).end) children.push(readTlv(buf, at));

  return children;
};

// Re-encodes `node` with the descendant at `childPath` (child indices) replaced by `replacement` (a whole TLV)
const replaceTlv = (buf, node, childPath, replacement) => {
  if (childPath.length === 0) return replacement;
  const content = Buffer.concat(
    readChildren(buf, node).map((child, i) =>
      i === childPath[0] ? replaceTlv(buf, child, childPath.slice(1), replacement) : buf.subarray(child.start, child.end),
    ),
  );

  return Buffer.concat([Buffer.from([node.tag, ...derLength(content.length)]), content]);
};

const ecdsaRawToDer = (raw) => {
  const derInteger = (bytes) => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start += 1;
    const value = bytes[start] & 0x80 ? Buffer.concat([Buffer.from([0]), bytes.subarray(start)]) : bytes.subarray(start);

    return Buffer.concat([Buffer.from([0x02, ...derLength(value.length)]), value]);
  };
  const half = raw.length / 2;
  const body = Buffer.concat([derInteger(raw.subarray(0, half)), derInteger(raw.subarray(half))]);

  return Buffer.concat([Buffer.from([0x30, ...derLength(body.length)]), body]);
};

// signtool /ds returns an ECDSA signature as raw r||s and /di embeds it unchanged (it rejects a DER input), but
// Authenticode needs the DER SEQUENCE { INTEGER r, INTEGER s } a normal sign writes: with raw r||s Windows reports
// the file as unsigned. Checked against every signtool up to 10.0.26100. Rewrites the signature in the PE's
// certificate table: ContentInfo > [0] > SignedData > signerInfos > SignerInfo > encryptedDigest (OCTET STRING).
// ponytail: assumes a single signature and nothing after the certificate table, which /di on our files gives
const fixEcdsaSignature = (filePath) => {
  const pe = fs.readFileSync(filePath);
  const entry = certificateTableEntry(pe);
  const tableStart = pe.readUInt32LE(entry);
  if (tableStart % 8 || tableStart + pe.readUInt32LE(entry + 4) !== pe.length) {
    throw new Error(`Unexpected certificate table at ${tableStart} in ${filePath}`);
  }

  const p7 = pe.subarray(tableStart + 8, tableStart + pe.readUInt32LE(tableStart));
  const contentInfo = readTlv(p7, 0);
  const signedData = readChildren(p7, readChildren(p7, contentInfo)[1])[0];
  const signedDataChildren = readChildren(p7, signedData);
  const signerInfo = readChildren(p7, signedDataChildren.at(-1))[0];
  const signatureIndex = readChildren(p7, signerInfo).findIndex(({ tag }) => tag === 0x04);
  const signature = readChildren(p7, signerInfo)[signatureIndex];
  const der = ecdsaRawToDer(p7.subarray(signature.contentStart, signature.end));
  const newP7 = replaceTlv(
    p7,
    contentInfo,
    [1, 0, signedDataChildren.length - 1, 0, signatureIndex],
    Buffer.concat([Buffer.from([0x04, ...derLength(der.length)]), der]),
  );

  // WIN_CERTIFICATE { dwLength, wRevision = 2.0, wCertificateType = PKCS_SIGNED_DATA }, padded to 8 bytes
  const tableLength = Math.ceil((8 + newP7.length) / 8) * 8;
  const table = Buffer.alloc(tableLength);
  table.writeUInt32LE(tableLength, 0);
  table.writeUInt16LE(0x0200, 4);
  table.writeUInt16LE(0x0002, 6);
  newP7.copy(table, 8);

  const fixed = Buffer.concat([pe.subarray(0, tableStart), table]);
  fixed.writeUInt32LE(tableLength, entry + 4);
  fs.writeFileSync(filePath, fixed);
};

const signByDigest = (filePath, timeout) => {
  signTool ??= findSignTool();
  if (!certPath) {
    const cert = Buffer.from(process.env.WIN_CODESIGN_CERT, 'base64');

    certPath = path.join(os.tmpdir(), 'win-codesign.cer');
    fs.writeFileSync(certPath, cert);
    isEcKey = new X509Certificate(cert).publicKey.asymmetricKeyType === 'ec';
  }

  const digestDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codesign-'));
  const digestPath = path.join(digestDir, `${path.basename(filePath)}.dig`);
  // timeout per step (signtool, curl), so a hung sign server or timestamp server ends in the caller's retry
  const run = (file, args) => execFileSync(file, args, { stdio: 'inherit', timeout });

  try {
    // A normal sign pads the file to 8 bytes before hashing, /dg does not, and /di then appends the certificate table
    // at an unaligned offset that Windows ignores (repo's pdf2svg.exe is 83339 bytes). Start like a normal sign: no
    // old signature (also undoes a failed attempt before a retry), size a multiple of 8.
    if (hasCertificateTable(filePath)) run(signTool, ['remove', '/s', filePath]);
    const size = fs.statSync(filePath).size;
    if (size % 8) fs.appendFileSync(filePath, Buffer.alloc(8 - (size % 8)));

    run(signTool, [
      'sign',
      '/dg',
      digestDir,
      '/fd',
      'SHA256',
      '/d',
      'Beam Studio',
      '/du',
      'https://github.com/flux3dp/beam-studio',
      '/f',
      certPath,
      filePath,
    ]);
    run('curl', [
      '--fail',
      '-sS',
      '-X',
      'POST',
      '-H',
      'Content-Type: application/octet-stream',
      '-H',
      `Credential: ${process.env.WIN_CODESIGN_CREDENTIAL}`,
      '-H',
      `File-Name: ${path.basename(digestPath)}`,
      '--data-binary',
      `@${digestPath}`,
      '-o',
      `${digestPath}.signed`,
      process.env.WIN_CODESIGN_SERVER,
    ]);
    run(signTool, ['sign', '/di', digestDir, filePath]);
    // before the timestamp: its countersignature covers the signature bytes
    if (isEcKey) fixEcdsaSignature(filePath);
    run(signTool, ['timestamp', '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256', filePath]);
    run(signTool, ['verify', '/pa', filePath]);
  } finally {
    fs.rmSync(digestDir, { force: true, recursive: true });
  }
};

// True only for a valid, trusted Authenticode signature; a stale or corrupt certificate table gets re-signed.
// Files that keep a valid signature: Swiftray's pre-signed Qt dlls, Python's and Microsoft's own dlls.
const hasValidSignature = (filePath) => {
  if (!hasCertificateTable(filePath)) return false;

  signTool ??= findSignTool();

  return spawnSync(signTool, ['verify', '/pa', '/q', filePath]).status === 0;
};

module.exports = async function customSign(configuration, packager) {
  const configuredTimeout = parseInt(process.env.SIGNTOOL_TIMEOUT, 10);
  const timeout = configuredTimeout || 10 * 60 * 60 * 1000; // 10 hours: a full-file upload can be slow
  // Each digest step takes seconds (the 559 MB installer took 5.6 s for all of them), and the sign server's
  // 1 s-apart retries on a failed sign fit too; a hung step (e.g. a PIN prompt on the server) fails fast instead
  const digestStepTimeout = configuredTimeout || 2 * 60 * 1000;
  const { exec } = require('child_process');
  const { statSync } = require('fs');

  if (process.env.SKIP_CODE_SIGN === 'true') {
    return Promise.resolve();
  }

  // Smart App Control blocks unsigned libraries (Bad Image 0xc0e90002): dlls and Python .pyd modules under
  // backend/ (Swiftray, flux_api with fluxclient/beamify) and native node modules in app.asar.unpacked
  // (fontmanager.node). Dlls outside backend/ are Electron's own and stay as they are. Exe files are always signed.
  const isLibrary = ['.dll', '.pyd', '.node'].some((ext) => configuration.path.endsWith(ext));

  if (configuration.path.endsWith('.dll') && !configuration.path.split(path.sep).includes('backend')) {
    return Promise.resolve();
  }

  // Signing a pre-signed file again only costs an upload and replaces Microsoft's or Python's own signatures
  if (isLibrary && hasValidSignature(configuration.path)) {
    console.log('Already signed, skipping:', configuration.path);
    return Promise.resolve();
  }

  // ponytail: falls back to the full-file upload below until the WIN_CODESIGN_CERT secret is set (server supports .dig); drop the fallback after
  if (process.env.WIN_CODESIGN_CERT) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        console.log('Digest signing file:', configuration.path);
        signByDigest(configuration.path, digestStepTimeout);

        return;
      } catch (err) {
        console.log(err);
        if (attempt > 5) throw err;
      }
    }
  }

  return new Promise((resolve, reject) => {
    let retryTime = 0;

    const executeCodeSign = async () => {
      const filePath = configuration.path;
      const fileSize = statSync(filePath).size;
      const fileName = path.basename(filePath);
      const contentType = 'application/octet-stream';

      console.log('Signing file:', filePath, 'with size:', fileSize);

      exec(
        `curl -X POST -H "Content-Length: ${fileSize}" -H "Content-Type: ${contentType}" -H "Credential: ${process.env.WIN_CODESIGN_CREDENTIAL}" -H "File-Name: ${fileName}" --data-binary "@${filePath}" -o "${filePath}" ${process.env.WIN_CODESIGN_SERVER}`,
        { timeout, env: process.env },
        (err, stdout, stderr) => {
          console.log(stdout);
          if (err) {
            console.log(err);
            console.log(stderr);
            retryTime += 1;
            if (retryTime > 5) {
              reject(err);
            } else {
              executeCodeSign();
            }
          } else {
            resolve();
          }
        },
      );
    };

    executeCodeSign();
  });
};
