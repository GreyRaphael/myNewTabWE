/**************************************************
* 	myNewTabWE by sakuyaa.
*	
*	https://github.com/sakuyaa/
**************************************************/
'use strict';

let upload = $id('upload');

let myNewTabWE = {
	config: {},
	sites: [],
	countdowns: [],
	notes: { text: '', todos: [] },
	
	//获取参数
	getStorage: async () => {
		try {
			const storage = await getStoredData();
			myNewTabWE.config = storage.config;
			myNewTabWE.sites = storage.sites;
			myNewTabWE.countdowns = storage.countdowns;
			myNewTabWE.notes = storage.notes;
		} catch (e) {
			notify(e, '获取myNewTabWE配置失败');
			throw e;
		}
	},
	setStorage: key => {
		const map = {
			config: { config: myNewTabWE.config },
			sites: { sites: myNewTabWE.sites },
			countdowns: { countdowns: myNewTabWE.countdowns }
		};
		const payload = map[key] || { sites: myNewTabWE.sites };
		saveStoredData(payload).catch(e => {
			notify(e, '设置myNewTabWE配置失败');
		});
	},
	
	//初始化导入导出功能
	initImportExport: () => {
		$id('import').addEventListener('click', () => {
			upload.value = '';
			upload.setAttribute('accept', 'application/json');
			upload.onchange = () => {
				if (!upload.files?.length) {
					return;
				}
				let reader = new FileReader();
				reader.onload = async () => {
					let json, storage = {};
					try {
						json = JSON.parse(reader.result);
					} catch(e) {
						notify(e, '导入myNewTabWE配置失败');
						return;
					}
					if (json.config && typeof json.config === 'object') {
						storage.config = pickConfig(json.config);
					}
					if (Array.isArray(json.sites)) {
						storage.sites = sanitizeSites(json.sites);
					}
					if (Array.isArray(json.countdowns)) {
						storage.countdowns = sanitizeCountdowns(json.countdowns);
					}
					if (json.notes && typeof json.notes === 'object') {
						storage.notes = sanitizeNotes(json.notes);
					}
					try {
						await ext.storage.local.clear();
						await ext.storage.local.set(storage);
						if (storage.config?.enableSync && syncManager.isAvailable()) {
							await syncManager.pushToSync().catch(e => console.warn('导入后同步失败：', e));
						}
						location.reload();
					} catch (e) {
						notify(e, '设置myNewTabWE配置失败');
					}
				};
				reader.readAsText(upload.files[0]);
			};
			upload.click();
		});
		$id('export').addEventListener('click', async () => {
			const latest = await getStoredData().catch(() => ({
				config: myNewTabWE.config,
				sites: myNewTabWE.sites,
				countdowns: myNewTabWE.countdowns,
				notes: myNewTabWE.notes
			}));
			const blobUrl = URL.createObjectURL(new Blob([JSON.stringify({
				config: latest.config,
				sites: latest.sites,
				countdowns: latest.countdowns,
				notes: latest.notes
			}, null, '\t')], { type: 'application/json' }));
			ext.downloads.download({
				filename: 'myNewTabWE.json',
				saveAs: true,
				url: blobUrl
			}).catch(e => {
				notify(e, '导出myNewTabWE配置失败');
			}).finally(() => {
				setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
			});
		});
	},
	//初始化选项
	initConf: () => {
		applyTheme(myNewTabWE.config.theme);
		$id('theme').value = myNewTabWE.config.theme;
		$id('nav-layout').value = myNewTabWE.config.navLayout;
		$id('show-clock').checked = myNewTabWE.config.showClock;
		$id('show-search').checked = myNewTabWE.config.showSearch;
		$id('newtab-open').checked = myNewTabWE.config.newTabOpen;
		$id('bing-max-history').value = myNewTabWE.config.bingMaxHistory;
		if (myNewTabWE.config.useBigImage == 2) {
			$id('UHD').checked = true;
		} else if (myNewTabWE.config.useBigImage == 1) {
			$id('1920').checked = true;
		} else if (myNewTabWE.config.useBigImage == 0) {
			$id('1366').checked = true;
		}
		$id('auto-change').checked = myNewTabWE.config.autoChange;
		$id('auto-download').checked = myNewTabWE.config.autoDownload;
		$id('download-dir').value = myNewTabWE.config.downloadDir;
		$id('title').value = myNewTabWE.config.title;
		$id('enable-sync').checked = myNewTabWE.config.enableSync;
	},
	//初始化云同步控制
	initSyncControls: async () => {
		const statusEl = $id('sync-status');
		const pushBtn = $id('sync-push');
		const pullBtn = $id('sync-pull');
		const toggleEl = $id('enable-sync');

		if (!syncManager.isAvailable()) {
			toggleEl.disabled = true;
			pushBtn.disabled = true;
			pullBtn.disabled = true;
			statusEl.textContent = '当前浏览器不支持云同步';
			return;
		}

		const { localSyncUpdatedAt = 0 } = await ext.storage.local.get('localSyncUpdatedAt');
		if (localSyncUpdatedAt) {
			statusEl.textContent = `上次同步：${new Date(localSyncUpdatedAt).toLocaleString()}`;
		}

		toggleEl.addEventListener('change', () => {
			myNewTabWE.config.enableSync = toggleEl.checked;
			myNewTabWE.setStorage('config');
			statusEl.textContent = toggleEl.checked
				? '已开启自动同步（可点击上传或拉取）'
				: '已关闭自动同步';
		});

		pushBtn.addEventListener('click', async () => {
			pushBtn.disabled = true;
			statusEl.textContent = '正在上传...';
			try {
				const res = await syncManager.pushToSync();
				const kb = (res.bytes / 1024).toFixed(1);
				statusEl.textContent = `已上传云端 (${kb} KB · ${new Date(res.updatedAt).toLocaleTimeString()})`;
			} catch (e) {
				statusEl.textContent = '上传失败';
				notify(e.message || e, '云同步上传失败');
			} finally {
				pushBtn.disabled = false;
			}
		});

		pullBtn.addEventListener('click', async () => {
			pullBtn.disabled = true;
			statusEl.textContent = '正在拉取...';
			try {
				const res = await syncManager.pullFromSync(true);
				if (res.pulled) {
					myNewTabWE.config = res.data.config;
					myNewTabWE.sites = res.data.sites;
					myNewTabWE.countdowns = res.data.countdowns;
					myNewTabWE.notes = res.data.notes;
					myNewTabWE.refreshAllViews();
					statusEl.textContent = `已从云端拉取 (${new Date().toLocaleTimeString()})`;
				} else {
					statusEl.textContent = res.reason === 'empty' ? '云端暂无同步数据' : '数据已是最新';
				}
			} catch (e) {
				statusEl.textContent = '拉取失败';
				notify(e.message || e, '云同步拉取失败');
			} finally {
				pullBtn.disabled = false;
			}
		});
	},
	//渲染搜索引擎管理表
	renderEngines: () => {
		const table = $id('engines-table');
		while (table.rows.length > 1) {
			table.deleteRow(1);
		}
		const engines = myNewTabWE.config.searchEngines || [];
		engines.forEach((engine, index) => {
			const tr = table.insertRow();
			const badgeTd = tr.insertCell();
			const badge = document.createElement('span');
			badge.className = 'engine-badge-preview';
			badge.style.backgroundColor = engine.color;
			badge.textContent = engine.badge;
			badgeTd.appendChild(badge);

			const nameTd = tr.insertCell();
			nameTd.textContent = engine.name;
			nameTd.title = engine.name;

			const urlTd = tr.insertCell();
			urlTd.textContent = engine.url;
			urlTd.title = engine.url;

			const opsTd = tr.insertCell();
			const upBtn = document.createElement('button');
			upBtn.type = 'button';
			upBtn.textContent = '上移';
			upBtn.disabled = index === 0;
			upBtn.addEventListener('click', () => {
				if (index > 0) {
					engines[index - 1] = engines.splice(index, 1, engines[index - 1])[0];
					myNewTabWE.setStorage('config');
					myNewTabWE.renderEngines();
				}
			});
			const downBtn = document.createElement('button');
			downBtn.type = 'button';
			downBtn.textContent = '下移';
			downBtn.disabled = index === engines.length - 1;
			downBtn.addEventListener('click', () => {
				if (index + 1 < engines.length) {
					engines[index + 1] = engines.splice(index, 1, engines[index + 1])[0];
					myNewTabWE.setStorage('config');
					myNewTabWE.renderEngines();
				}
			});
			const delBtn = document.createElement('button');
			delBtn.type = 'button';
			delBtn.textContent = '删除';
			delBtn.disabled = engines.length <= 1;
			delBtn.addEventListener('click', () => {
				if (engines.length <= 1) {
					return;
				}
				engines.splice(index, 1);
				if (!engines.some(e => e.id === myNewTabWE.config.searchEngine)) {
					myNewTabWE.config.searchEngine = engines[0].id;
				}
				myNewTabWE.setStorage('config');
				myNewTabWE.renderEngines();
			});
			opsTd.appendChild(upBtn);
			opsTd.appendChild(document.createTextNode(' '));
			opsTd.appendChild(downBtn);
			opsTd.appendChild(document.createTextNode(' '));
			opsTd.appendChild(delBtn);
		});
	},
	initEngines: () => {
		myNewTabWE.renderEngines();
		$id('engine-add-form').addEventListener('submit', e => {
			e.preventDefault();
			const name = $id('engine-name-input').value.trim();
			const badge = $id('engine-badge-input').value.trim() || getGlyph(name, '');
			const url = $id('engine-url-input').value.trim();
			if (!name || !/^https?:\/\//i.test(url) || !url.includes('%s')) {
				notify('URL 必须以 http:// 或 https:// 开头且包含 %s 占位符', '搜索引擎格式错误');
				return;
			}
			myNewTabWE.config.searchEngines.push({
				id: generateId(),
				name,
				url,
				color: hashColor(name),
				badge: badge.slice(0, 3)
			});
			myNewTabWE.setStorage('config');
			myNewTabWE.renderEngines();
			$id('engine-name-input').value = '';
			$id('engine-badge-input').value = '';
			$id('engine-url-input').value = '';
		});
		$id('engine-default').addEventListener('click', () => {
			if (confirm('是否恢复默认搜索引擎列表？')) {
				myNewTabWE.config.searchEngines = cloneDefaultEngines();
				if (!myNewTabWE.config.searchEngines.some(e => e.id === myNewTabWE.config.searchEngine)) {
					myNewTabWE.config.searchEngine = myNewTabWE.config.searchEngines[0].id;
				}
				myNewTabWE.setStorage('config');
				myNewTabWE.renderEngines();
			}
		});
	},
	//渲染倒计时/纪念日管理表
	renderCountdowns: () => {
		const table = $id('countdowns-table');
		while (table.rows.length > 1) {
			table.deleteRow(1);
		}
		myNewTabWE.countdowns.forEach((item, index) => {
			const tr = table.insertRow();
			const titleTd = tr.insertCell();
			titleTd.textContent = item.title;
			titleTd.title = item.title;

			const dateTd = tr.insertCell();
			dateTd.textContent = item.date;

			const repeatTd = tr.insertCell();
			repeatTd.textContent = item.repeatYearly ? '是' : '否';

			const opsTd = tr.insertCell();
			const upBtn = document.createElement('button');
			upBtn.type = 'button';
			upBtn.textContent = '上移';
			upBtn.disabled = index === 0;
			upBtn.addEventListener('click', () => {
				if (index > 0) {
					myNewTabWE.countdowns[index - 1] = myNewTabWE.countdowns.splice(index, 1, myNewTabWE.countdowns[index - 1])[0];
					myNewTabWE.setStorage('countdowns');
					myNewTabWE.renderCountdowns();
				}
			});
			const downBtn = document.createElement('button');
			downBtn.type = 'button';
			downBtn.textContent = '下移';
			downBtn.disabled = index === myNewTabWE.countdowns.length - 1;
			downBtn.addEventListener('click', () => {
				if (index + 1 < myNewTabWE.countdowns.length) {
					myNewTabWE.countdowns[index + 1] = myNewTabWE.countdowns.splice(index, 1, myNewTabWE.countdowns[index + 1])[0];
					myNewTabWE.setStorage('countdowns');
					myNewTabWE.renderCountdowns();
				}
			});
			const delBtn = document.createElement('button');
			delBtn.type = 'button';
			delBtn.textContent = '删除';
			delBtn.addEventListener('click', () => {
				myNewTabWE.countdowns.splice(index, 1);
				myNewTabWE.setStorage('countdowns');
				myNewTabWE.renderCountdowns();
			});
			opsTd.appendChild(upBtn);
			opsTd.appendChild(document.createTextNode(' '));
			opsTd.appendChild(downBtn);
			opsTd.appendChild(document.createTextNode(' '));
			opsTd.appendChild(delBtn);
		});
	},
	initCountdowns: () => {
		myNewTabWE.renderCountdowns();
		$id('countdown-add-form').addEventListener('submit', e => {
			e.preventDefault();
			const title = $id('countdown-title-input').value.trim();
			const date = $id('countdown-date-input').value;
			const repeatYearly = $id('countdown-repeat-input').checked;
			if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
				return;
			}
			myNewTabWE.countdowns.push({
				id: generateId(),
				title,
				date,
				repeatYearly
			});
			myNewTabWE.setStorage('countdowns');
			myNewTabWE.renderCountdowns();
			$id('countdown-title-input').value = '';
			$id('countdown-date-input').value = '';
			$id('countdown-repeat-input').checked = false;
		});
	},
	//渲染导航网址列表
	renderSites: () => {
		const sitesEl = $id('sites');
		for (const el of Array.from(sitesEl.children)) {
			if (el.id !== 'template-group') {
				el.remove();
			}
		}
		for (let group of myNewTabWE.sites) {
			sitesEl.appendChild(myNewTabWE.buildGroup(group));
		}
	},
	refreshAllViews: () => {
		myNewTabWE.initConf();
		myNewTabWE.renderEngines();
		myNewTabWE.renderCountdowns();
		myNewTabWE.renderSites();
	},
	//初始化导航网址
	initSites: ()=> {
		myNewTabWE.renderSites();
		$id('new-group').addEventListener('click', () => {
			let name = prompt('请输入分组名');
			if (name != null) {
				let group = {
					name: name,
					list: []
				};
				myNewTabWE.sites.push(group);
				myNewTabWE.setStorage('sites');
				let node = myNewTabWE.buildGroup(group);
				$id('sites').appendChild(node);
				node.scrollIntoView({behavior: 'smooth', block: 'end'});   //与滚动区的可视区域的底端对齐
			}
		});
	},
	//初始化编辑界面
	initEdit: () => {
		$id('edit-upload').addEventListener('click', () => {
			upload.value = '';
			upload.setAttribute('accept', 'image/*');
			upload.onchange = () => {
				if (!upload.files?.length) {
					return;
				}
				let reader = new FileReader();
				reader.onload = () => {
					$id('edit-icon').value = reader.result;
				};
				reader.readAsDataURL(upload.files[0]);
			};
			upload.click();
		});
		let count = 0;   //用来判断获取到的图标时的模态框是否还是原来的
		$id('edit-modal').setAttribute('count', count);
		$id('edit-geticon').addEventListener('click', async () => {
			const btn = $id('edit-geticon');
			const currentCount = parseInt($id('edit-modal').getAttribute('count'), 10);
			btn.disabled = true;
			btn.textContent = '正在获取';
			try {
				const dataUrl = await fetchSiteIcon($id('edit-url').value);
				if (currentCount === parseInt($id('edit-modal').getAttribute('count'), 10)) {
					$id('edit-icon').value = dataUrl;
				}
			} catch (e) {
				if (currentCount === parseInt($id('edit-modal').getAttribute('count'), 10)) {
					notify(e.message || e, '获取图标失败');
				}
			} finally {
				if (currentCount === parseInt($id('edit-modal').getAttribute('count'), 10)) {
					btn.textContent = '自动获取';
				}
				btn.disabled = false;
			}
		});
	},
	
	init: () => {
		myNewTabWE.initImportExport();
		myNewTabWE.initConf();
		myNewTabWE.confListener();
		myNewTabWE.initSyncControls();
		myNewTabWE.initEngines();
		myNewTabWE.initCountdowns();
		myNewTabWE.initSites();
		myNewTabWE.initEdit();
	},
	
	//初始化选项事件
	confListener: () => {
		$id('config-default').addEventListener('click', () => {
			if (confirm('是否恢复默认选项？')) {
				myNewTabWE.config = pickConfig({});
				myNewTabWE.setStorage('config');
				myNewTabWE.initConf();   //重新初始化选项
				myNewTabWE.renderEngines();
			}
		});
		$id('theme').addEventListener('change', e => {
			myNewTabWE.config.theme = e.target.value;
			applyTheme(myNewTabWE.config.theme);
			myNewTabWE.setStorage('config');
		});
		$id('nav-layout').addEventListener('change', e => {
			myNewTabWE.config.navLayout = e.target.value;
			myNewTabWE.setStorage('config');
		});
		$id('show-clock').addEventListener('click', e => {
			myNewTabWE.config.showClock = e.target.checked;
			myNewTabWE.setStorage('config');
		});
		$id('show-search').addEventListener('click', e => {
			myNewTabWE.config.showSearch = e.target.checked;
			myNewTabWE.setStorage('config');
		});
		$id('newtab-open').addEventListener('click', e => {
			myNewTabWE.config.newTabOpen = e.target.checked;
			myNewTabWE.setStorage('config');
		});
		$id('bing-max-history').addEventListener('change', e => {
			myNewTabWE.config.bingMaxHistory = parseInt(e.target.value, 10);
			myNewTabWE.setStorage('config');
		});
		$id('UHD').addEventListener('click', () => {
			myNewTabWE.config.useBigImage = 2;
			myNewTabWE.setStorage('config');
		});
		$id('1920').addEventListener('click', () => {
			myNewTabWE.config.useBigImage = 1;
			myNewTabWE.setStorage('config');
		});
		$id('1366').addEventListener('click', () => {
			myNewTabWE.config.useBigImage = 0;
			myNewTabWE.setStorage('config');
		});
		$id('auto-change').addEventListener('click', e => {
			myNewTabWE.config.autoChange = e.target.checked;
			myNewTabWE.setStorage('config');
		});
		$id('auto-download').addEventListener('click', e => {
			myNewTabWE.config.autoDownload = e.target.checked;
			myNewTabWE.setStorage('config');
		});
		$id('download-dir').addEventListener('change', e => {
			myNewTabWE.config.downloadDir = e.target.value;
			myNewTabWE.setStorage('config');
		});
		$id('title').addEventListener('change', e => {
			myNewTabWE.config.title = e.target.value;
			myNewTabWE.setStorage('config');
		});
	},
	buildGroup: group => {
		let node = $id('template-group').cloneNode(true);
		node.removeAttribute('id');
		node.removeAttribute('hidden');
		let table = node.querySelector('.group-table'),
			row = node.querySelector('.template-row');
		
		node.querySelector('.group-name').textContent = group.name;
		node.querySelector('.group-up').addEventListener('click', () => {
			let index = myNewTabWE.sites.indexOf(group);
			if (index) {   //不是第一个
				myNewTabWE.sites[index - 1] = myNewTabWE.sites.splice(index, 1, myNewTabWE.sites[index - 1])[0];
				myNewTabWE.setStorage('sites');
				node.parentNode.insertBefore(node, node.previousElementSibling);
				node.scrollIntoView({behavior: 'smooth', block: 'start'});
			}
		});
		node.querySelector('.group-down').addEventListener('click', () => {
			let index = myNewTabWE.sites.indexOf(group);
			if (index + 1 < myNewTabWE.sites.length) {   //不是最后一个
				myNewTabWE.sites[index + 1] = myNewTabWE.sites.splice(index, 1, myNewTabWE.sites[index + 1])[0];
				myNewTabWE.setStorage('sites');
				node.parentNode.insertBefore(node.nextElementSibling, node);
				node.scrollIntoView({behavior: 'smooth', block: 'start'});
			}
		});
		node.querySelector('.group-add').addEventListener('click', () => {
			let site = {
				title: '',
				url: '',
				icon: ''
			};
			myNewTabWE.editSite(site).then(() => {
				group.list.push(site);
				myNewTabWE.setStorage('sites');
				let node = myNewTabWE.buildTr(site, group.list, row.cloneNode(true));
				table.appendChild(node);
				node.scrollIntoView({behavior: 'smooth', block: 'end'});   //与滚动区的可视区域的底端对齐
			}, () => {});
		});
		node.querySelector('.group-rename').addEventListener('click', () => {
			let name = prompt('请输入分组名', group.name);
			if (name != null) {
				group.name = name;
				myNewTabWE.setStorage('sites');
				node.querySelector('.group-name').textContent = group.name;
			}
		});
		node.querySelector('.group-delete').addEventListener('click', () => {
			myNewTabWE.sites.splice(myNewTabWE.sites.indexOf(group), 1);
			myNewTabWE.setStorage('sites');
			$id('sites').removeChild(node);
		});
		for (let site of group.list) {
			table.appendChild(myNewTabWE.buildTr(site, group.list, row.cloneNode(true)));
		}
		return node;
	},
	buildTr: (site, list, node) => {
		node.removeAttribute('class');
		node.removeAttribute('hidden');
		let title = node.querySelector('.row-title'),
			iconCell = node.querySelector('.row-icon'),
			url = node.querySelector('.row-url');
		const updateRow = () => {
			title.textContent = title.title = site.title;
			iconCell.textContent = '';
			iconCell.appendChild(createSiteIconElement(site, 'site-row-icon'));
			url.textContent = url.title = site.url;
		};
		updateRow();
		node.querySelector('.row-up').addEventListener('click', () => {
			let index = list.indexOf(site);
			if (index) {   //不是第一个
				list[index - 1] = list.splice(index, 1, list[index - 1])[0];
				myNewTabWE.setStorage('sites');
				node.parentNode.insertBefore(node, node.previousElementSibling);
			}
		});
		node.querySelector('.row-down').addEventListener('click', () => {
			let index = list.indexOf(site);
			if (index + 1 < list.length) {   //不是最后一个
				list[index + 1] = list.splice(index, 1, list[index + 1])[0];
				myNewTabWE.setStorage('sites');
				node.parentNode.insertBefore(node.nextElementSibling, node);
			}
		});
		node.querySelector('.row-edit').addEventListener('click', () => {
			myNewTabWE.editSite(site).then(() => {
				updateRow();
				myNewTabWE.setStorage('sites');
			}, () => {});
		});
		node.querySelector('.row-delete').addEventListener('click', () => {
			list.splice(list.indexOf(site), 1);
			myNewTabWE.setStorage('sites');
			node.parentNode.removeChild(node);
		});
		return node;
	},
	editSite: site => {
		return new Promise((resolve, reject) => {
			$id('edit-title').value = site.title;
			$id('edit-url').value = site.url;
			$id('edit-icon').value = site.icon;
			$id('edit-geticon').textContent = '自动获取';
			$id('edit-confirm').onclick = () => {
				site.title = $id('edit-title').value;
				site.url = $id('edit-url').value;
				site.icon = $id('edit-icon').value;
				$id('edit-modal').style.display = 'none';
				$id('edit-modal').setAttribute('count', parseInt($id('edit-modal').getAttribute('count'), 10) + 1);
				resolve();
			};
			$id('edit-cancel').onclick = () => {
				$id('edit-modal').style.display = 'none';
				$id('edit-modal').setAttribute('count', parseInt($id('edit-modal').getAttribute('count'), 10) + 1);
				reject();
			};
			$id('edit-modal').style.display = 'flex';
			$id('edit-title').focus();
		});
	}
};

myNewTabWE.getStorage().then(myNewTabWE.init, () => {});
