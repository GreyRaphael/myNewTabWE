/**************************************************
*	myNewTab WE by sakuyaa & GreyRaphael
*
*	https://github.com/GreyRaphael/myNewTabWE
**************************************************/
'use strict';

const syncManager = (() => {
	const MAX_ITEM_BYTES = 6000;
	const MAX_TOTAL_BYTES = 96 * 1024;
	const encoder = new TextEncoder();
	let pushTimer = null;

	function byteLength(str) {
		return encoder.encode(String(str)).length;
	}

	function isAvailable() {
		return Boolean(ext?.storage?.sync);
	}

	function prepareSitesForSync(sites) {
		return sanitizeSites(sites).map(group => ({
			name: group.name,
			list: group.list.map(site => ({
				title: site.title,
				url: site.url,
				icon: site.icon && (!site.icon.startsWith('data:') || site.icon.length <= 1500)
					? site.icon
					: ''
			}))
		}));
	}

	function splitChunks(str, maxBytes = MAX_ITEM_BYTES) {
		const chunks = [];
		let current = '';
		let currentBytes = 0;
		for (const ch of String(str)) {
			const chBytes = encoder.encode(ch).length;
			if (currentBytes + chBytes > maxBytes && current.length > 0) {
				chunks.push(current);
				current = ch;
				currentBytes = chBytes;
			} else {
				current += ch;
				currentBytes += chBytes;
			}
		}
		if (current.length > 0 || chunks.length === 0) {
			chunks.push(current);
		}
		return chunks;
	}

	function buildLocalIconMap(sites) {
		const map = new Map();
		for (const group of sanitizeSites(sites)) {
			for (const site of group.list) {
				if (site.url && site.icon && site.icon.startsWith('data:') && !map.has(site.url)) {
					map.set(site.url, site.icon);
				}
			}
		}
		return map;
	}

	async function pushToSync(data) {
		if (!isAvailable()) {
			throw new Error('当前浏览器不支持 storage.sync 云同步');
		}
		const source = data || await getStoredData();
		const syncConfig = pickConfig(source.config);
		const syncCountdowns = sanitizeCountdowns(source.countdowns);
		const syncNotes = sanitizeNotes(source.notes);
		const syncSites = prepareSitesForSync(source.sites);

		if (byteLength(JSON.stringify(syncConfig)) > MAX_ITEM_BYTES) {
			throw new Error('基础设置与搜索引擎列表超出单条同步限制（6000 字节）');
		}
		if (byteLength(JSON.stringify(syncCountdowns)) > MAX_ITEM_BYTES) {
			throw new Error('倒计时列表超出单条同步限制（6000 字节）');
		}
		if (byteLength(JSON.stringify(syncNotes)) > MAX_ITEM_BYTES) {
			throw new Error('便签与待办内容超出单条同步限制（6000 字节）');
		}

		const siteChunks = splitChunks(JSON.stringify(syncSites), MAX_ITEM_BYTES);
		const updatedAt = Date.now();
		const payload = {
			sync_config: syncConfig,
			sync_countdowns: syncCountdowns,
			sync_notes: syncNotes,
			sync_meta: {
				version: 1,
				updatedAt,
				siteChunks: siteChunks.length
			}
		};
		for (let i = 0; i < siteChunks.length; i++) {
			payload[`sync_sites_${i}`] = siteChunks[i];
		}

		const totalBytes = byteLength(JSON.stringify(payload));
		if (totalBytes > MAX_TOTAL_BYTES) {
			throw new Error('同步数据总量超出浏览器云同步上限（96 KB）');
		}

		const existing = await ext.storage.sync.get(null);
		const staleKeys = Object.keys(existing).filter(key => {
			if (!key.startsWith('sync_sites_')) {
				return false;
			}
			const idx = parseInt(key.slice('sync_sites_'.length), 10);
			return Number.isNaN(idx) || idx >= siteChunks.length;
		});
		if (staleKeys.length) {
			await ext.storage.sync.remove(staleKeys);
		}

		await ext.storage.sync.set(payload);
		await ext.storage.local.set({ localSyncUpdatedAt: updatedAt });
		return { ok: true, updatedAt, bytes: totalBytes };
	}

	async function pullFromSync(force = false) {
		if (!isAvailable()) {
			return { pulled: false, reason: 'unavailable' };
		}
		const [{ sync_meta: meta }, { localSyncUpdatedAt = 0 }, currentLocal] = await Promise.all([
			ext.storage.sync.get('sync_meta'),
			ext.storage.local.get('localSyncUpdatedAt'),
			getStoredData()
		]);
		if (!meta || !meta.updatedAt || !meta.siteChunks) {
			return { pulled: false, reason: 'empty' };
		}
		if (!force && meta.updatedAt <= localSyncUpdatedAt) {
			return { pulled: false, reason: 'up-to-date' };
		}

		const keys = ['sync_config', 'sync_countdowns', 'sync_notes'];
		for (let i = 0; i < meta.siteChunks; i++) {
			keys.push(`sync_sites_${i}`);
		}
		const syncData = await ext.storage.sync.get(keys);

		let siteStr = '';
		for (let i = 0; i < meta.siteChunks; i++) {
			if (typeof syncData[`sync_sites_${i}`] !== 'string') {
				return { pulled: false, reason: 'incomplete' };
			}
			siteStr += syncData[`sync_sites_${i}`];
		}

		let parsedSites;
		try {
			parsedSites = JSON.parse(siteStr);
		} catch {
			return { pulled: false, reason: 'corrupt' };
		}

		const localIconMap = buildLocalIconMap(currentLocal.sites);
		const mergedSites = sanitizeSites(parsedSites).map(group => ({
			name: group.name,
			list: group.list.map(site => ({
				...site,
				icon: site.icon || localIconMap.get(site.url) || ''
			}))
		}));

		const mergedConfig = pickConfig(syncData.sync_config);
		mergedConfig.enableSync = currentLocal.config.enableSync;
		const mergedCountdowns = sanitizeCountdowns(syncData.sync_countdowns);
		const mergedNotes = sanitizeNotes(syncData.sync_notes);

		await ext.storage.local.set({
			config: mergedConfig,
			sites: mergedSites,
			countdowns: mergedCountdowns,
			notes: mergedNotes,
			localSyncUpdatedAt: meta.updatedAt
		});

		return {
			pulled: true,
			data: {
				config: mergedConfig,
				sites: mergedSites,
				countdowns: mergedCountdowns,
				notes: mergedNotes
			}
		};
	}

	function schedulePush() {
		if (!isAvailable()) {
			return;
		}
		clearTimeout(pushTimer);
		pushTimer = setTimeout(async () => {
			try {
				const data = await getStoredData();
				if (data.config.enableSync) {
					await pushToSync(data);
				}
			} catch (e) {
				console.warn('自动云同步失败：', e);
			}
		}, 800);
	}

	function onSyncChanged(callback) {
		if (!isAvailable() || !ext?.storage?.onChanged) {
			return;
		}
		ext.storage.onChanged.addListener(async (changes, areaName) => {
			if (areaName !== 'sync' || !changes.sync_meta) {
				return;
			}
			try {
				const current = await getStoredData();
				if (!current.config.enableSync) {
					return;
				}
				const res = await pullFromSync(false);
				if (res.pulled && typeof callback === 'function') {
					callback(res.data);
				}
			} catch (e) {
				console.warn('接收云同步变更失败：', e);
			}
		});
	}

	return {
		isAvailable,
		prepareSitesForSync,
		splitChunks,
		pushToSync,
		pullFromSync,
		schedulePush,
		onSyncChanged
	};
})();
