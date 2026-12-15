import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ARTIFACTS_DIR = path.join(DIST_DIR, 'artifacts');
const ASSET_DIRS = ['css', 'html', 'image', 'js'];

function readJson(filePath) {
	return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function deepMerge(target, source) {
	const out = { ...target };
	for (const [key, value] of Object.entries(source)) {
		if (
			value &&
			typeof value === 'object' &&
			!Array.isArray(value) &&
			out[key] &&
			typeof out[key] === 'object' &&
			!Array.isArray(out[key])
		) {
			out[key] = deepMerge(out[key], value);
		} else {
			out[key] = value;
		}
	}
	return out;
}

function encodeVarint(value) {
	let n = BigInt(value);
	const bytes = [];
	while (n >= 0x80n) {
		bytes.push(Number((n & 0x7fn) | 0x80n));
		n >>= 7n;
	}
	bytes.push(Number(n));
	return Buffer.from(bytes);
}

function encodeBytesField(fieldNumber, buf) {
	return Buffer.concat([
		encodeVarint((fieldNumber << 3) | 2),
		encodeVarint(buf.length),
		buf
	]);
}

function loadCrxPrivateKey() {
	const pemEnv = process.env.CRX_PRIVATE_KEY?.trim();
	const pemPath = process.env.CRX_PRIVATE_KEY_PATH?.trim();

	if (pemEnv) {
		return {
			privateKey: crypto.createPrivateKey(pemEnv),
			ephemeral: false
		};
	}
	if (pemPath) {
		return {
			privateKey: crypto.createPrivateKey(fs.readFileSync(path.resolve(ROOT_DIR, pemPath), 'utf8')),
			ephemeral: false
		};
	}
	const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
	return { privateKey, ephemeral: true };
}

function toCrxExtensionId(crxId) {
	let id = '';
	for (const byte of crxId) {
		id += String.fromCharCode(97 + ((byte >> 4) & 0x0f));
		id += String.fromCharCode(97 + (byte & 0x0f));
	}
	return id;
}

function packZip(sourceDir, outFile) {
	fs.rmSync(outFile, { force: true });
	execFileSync('zip', ['-r', '-X', '-q', outFile, '.'], { cwd: sourceDir });
}

function buildCrx3(zipBuffer, privateKey) {
	const keyType = privateKey.asymmetricKeyType;
	let proofFieldNumber;
	let signAlgorithm;
	if (keyType === 'rsa') {
		proofFieldNumber = 2; // sha256_with_rsa (PKCS#1 v1.5)
		signAlgorithm = 'RSA-SHA256';
	} else if (keyType === 'ec') {
		proofFieldNumber = 3; // sha256_with_ecdsa
		signAlgorithm = 'SHA256';
	} else {
		throw new Error(`不支持的 CRX 私钥类型: ${keyType}`);
	}

	const publicKey = crypto.createPublicKey(privateKey);
	const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' });
	const crxId = crypto.createHash('sha256').update(publicKeyDer).digest().subarray(0, 16);
	const signedData = encodeBytesField(1, crxId);

	const signedHeaderSize = Buffer.alloc(4);
	signedHeaderSize.writeUInt32LE(signedData.length, 0);
	const signedPayload = Buffer.concat([
		Buffer.from('CRX3 SignedData\x00', 'ascii'),
		signedHeaderSize,
		signedData,
		zipBuffer
	]);

	const signer = crypto.createSign(signAlgorithm);
	signer.update(signedPayload);
	const signature = signer.sign(privateKey);

	const proof = Buffer.concat([
		encodeBytesField(1, publicKeyDer),
		encodeBytesField(2, signature)
	]);
	const header = Buffer.concat([
		encodeBytesField(proofFieldNumber, proof),
		encodeBytesField(10000, signedData)
	]);

	const versionBuf = Buffer.alloc(4);
	versionBuf.writeUInt32LE(3, 0);
	const headerSizeBuf = Buffer.alloc(4);
	headerSizeBuf.writeUInt32LE(header.length, 0);

	const crxBuffer = Buffer.concat([
		Buffer.from('Cr24', 'ascii'),
		versionBuf,
		headerSizeBuf,
		header,
		zipBuffer
	]);

	// 自检 CRX3 头部与签名
	if (crxBuffer.subarray(0, 4).toString('ascii') !== 'Cr24' || crxBuffer.readUInt32LE(4) !== 3) {
		throw new Error('CRX3 头部校验失败');
	}
	const verifier = crypto.createVerify(signAlgorithm);
	verifier.update(signedPayload);
	if (!verifier.verify(publicKey, signature)) {
		throw new Error('CRX3 签名自检失败');
	}

	return {
		crxBuffer,
		extensionId: toCrxExtensionId(crxId)
	};
}

function copyAssets(destDir) {
	fs.mkdirSync(destDir, { recursive: true });
	for (const dir of ASSET_DIRS) {
		fs.cpSync(path.join(SRC_DIR, dir), path.join(destDir, dir), { recursive: true });
	}
}

function main() {
	const baseManifest = readJson(path.join(SRC_DIR, 'manifest.base.json'));
	const version = (process.env.VERSION || baseManifest.version).replace(/^v/, '');
	baseManifest.version = version;

	const firefoxManifest = deepMerge(baseManifest, readJson(path.join(SRC_DIR, 'manifest.firefox.json')));
	if (process.env.FIREFOX_ADDON_ID?.trim()) {
		firefoxManifest.browser_specific_settings.gecko.id = process.env.FIREFOX_ADDON_ID.trim();
	}
	const chromiumManifest = deepMerge(baseManifest, readJson(path.join(SRC_DIR, 'manifest.chromium.json')));

	fs.rmSync(DIST_DIR, { recursive: true, force: true });
	fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

	const firefoxDir = path.join(DIST_DIR, 'firefox');
	const chromiumDir = path.join(DIST_DIR, 'chromium');

	copyAssets(firefoxDir);
	fs.writeFileSync(path.join(firefoxDir, 'manifest.json'), JSON.stringify(firefoxManifest, null, '\t') + '\n');

	copyAssets(chromiumDir);
	fs.writeFileSync(path.join(chromiumDir, 'manifest.json'), JSON.stringify(chromiumManifest, null, '\t') + '\n');

	const xpiPath = path.join(ARTIFACTS_DIR, `myNewTabWE-${version}-firefox.xpi`);
	packZip(firefoxDir, xpiPath);

	const tempZipPath = path.join(DIST_DIR, `myNewTabWE-${version}-chromium.zip`);
	packZip(chromiumDir, tempZipPath);
	const zipBuffer = fs.readFileSync(tempZipPath);
	fs.rmSync(tempZipPath, { force: true });

	const { privateKey, ephemeral } = loadCrxPrivateKey();
	const { crxBuffer, extensionId } = buildCrx3(zipBuffer, privateKey);
	const crxPath = path.join(ARTIFACTS_DIR, `myNewTabWE-${version}-chromium.crx`);
	fs.writeFileSync(crxPath, crxBuffer);

	if (ephemeral) {
		console.log('[build] 未提供 CRX_PRIVATE_KEY，已使用临时 RSA-2048 密钥签名（扩展 ID 每次构建会变化）');
	}
	console.log(`[build] 版本: ${version}`);
	console.log(`[build] Firefox  目录: ${path.relative(ROOT_DIR, firefoxDir)}`);
	console.log(`[build] Chromium 目录: ${path.relative(ROOT_DIR, chromiumDir)} (ID: ${extensionId})`);
	console.log(`[build] XPI 产物: ${path.relative(ROOT_DIR, xpiPath)} (${fs.statSync(xpiPath).size} bytes)`);
	console.log(`[build] CRX 产物: ${path.relative(ROOT_DIR, crxPath)} (${fs.statSync(crxPath).size} bytes)`);
}

main();
