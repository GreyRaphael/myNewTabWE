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
	
	//获取参数
	getStorage: async () => {
		try {
			const storage = await getStoredData();
			myNewTabWE.config = storage.config;
			myNewTabWE.sites = storage.sites;
		} catch (e) {
			notify(e, '获取myNewTabWE配置失败');
			throw e;
		}
	},
	setStorage: isConfig => {
		if (isConfig) {   //保存配置
			ext.storage.local.set({config: myNewTabWE.config}).then(null, e => {
				notify(e, '设置myNewTabWE配置失败');
			});
		} else {   //保存网址列表
			ext.storage.local.set({sites: myNewTabWE.sites}).then(null, e => {
				notify(e, '设置myNewTabWE配置失败');
			});
		}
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
				reader.onload = () => {
					let json, storage = {};
					try {
						json = JSON.parse(reader.result);
					} catch(e) {
						notify(e, '导入myNewTabWE配置失败');
						return;
					}
					if (json.config && typeof json.config === 'object') {
						const { weatherSrc: _ignoredWeatherSrc, ...cleanConfig } = json.config;
						storage.config = { ...DEFAULT_CONFIG.config, ...cleanConfig };
					}
					if (Array.isArray(json.sites)) {
						storage.sites = json.sites;
					}
					if (json.css && typeof json.css === 'object') {
						storage.css = {
							version: json.css.version ?? 0,
							index: json.css.index ?? ''
						};
					}
					ext.storage.local.clear().then(() => ext.storage.local.set(storage)).then(() => {
						location.reload();   //刷新网页
					}, e => {
						notify(e, '设置myNewTabWE配置失败');
					});
				};
				reader.readAsText(upload.files[0]);
			};
			upload.click();
		});
		$id('export').addEventListener('click', async () => {
			let css = { ...DEFAULT_CONFIG.css };
			try {   //获取定制css内容
				const data = await getStoredData();
				css = data.css;
			} catch(e) {
				notify(e, '获取定制css内容失败');
			}
			const blobUrl = URL.createObjectURL(new Blob([JSON.stringify({
				config: myNewTabWE.config,
				sites: myNewTabWE.sites,
				css: css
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
		$id('newtab-open').checked = myNewTabWE.config.newTabOpen;
		if (myNewTabWE.config.bingMaxHistory > 8 || myNewTabWE.config.bingMaxHistory < 2) {
			myNewTabWE.config.bingMaxHistory = 8;
			myNewTabWE.setStorage(true);
		}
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
		$id('user-image').checked = myNewTabWE.config.userImage;
		$id('user-image-src').value = myNewTabWE.config.userImageSrc;
		$id('title').value = myNewTabWE.config.title;
	},
	//初始化导航网址
	initSites: ()=> {
		for (let group of myNewTabWE.sites) {
			$id('sites').appendChild(myNewTabWE.buildGroup(group));
		}
		$id('new-group').addEventListener('click', () => {
			let name = prompt('请输入分组名');
			if (name != null) {
				let group = {
					name: name,
					list: []
				};
				myNewTabWE.sites.push(group);
				myNewTabWE.setStorage();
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
			let targetUrl;
			try {
				targetUrl = new URL($id('edit-url').value.trim());
				if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
					throw new Error('Unsupported protocol');
				}
			} catch {
				notify($id('edit-url').value, '不是标准http网址');
				return;
			}

			// 必须在首次 await 网络请求前于用户手势内申请权限
			const originPattern = `${targetUrl.protocol}//${targetUrl.hostname}/*`;
			let granted = false;
			try {
				granted = await ext.permissions.request({ origins: [originPattern] });
			} catch (e) {
				notify(e, '请求站点权限失败');
				return;
			}
			if (!granted) {
				notify('需要授予访问该站点的权限才能自动获取图标', '获取图标失败');
				return;
			}

			const btn = $id('edit-geticon');
			const currentCount = parseInt($id('edit-modal').getAttribute('count'));
			btn.disabled = true;
			btn.textContent = '正在获取';

			try {
				const fallbackIconUrl = `${targetUrl.origin}/favicon.ico`;
				let iconUrl = fallbackIconUrl;

				try {
					const pageRes = await fetch(targetUrl.href);
					if (pageRes.ok) {
						const html = await pageRes.text();
						const doc = new DOMParser().parseFromString(html, 'text/html');
						const iconEl = doc.querySelector('link[rel~="icon"], link[rel="shortcut icon"]');
						const rawHref = iconEl?.getAttribute('href')?.trim();
						if (rawHref) {
							iconUrl = new URL(rawHref, pageRes.url || targetUrl.href).href;
						} else {
							console.log(targetUrl.href + ' 没有指定图标，尝试获取favicon.ico');
						}
					} else {
						console.log(new Error(`${pageRes.status} ${pageRes.statusText}`.trim()));
					}
				} catch (e) {
					console.log('解析页面图标失败，尝试获取favicon.ico：', e);
				}

				let iconRes;
				try {
					iconRes = await fetch(iconUrl);
					if (!iconRes.ok && iconUrl !== fallbackIconUrl) {
						iconRes = await fetch(fallbackIconUrl);
					}
				} catch (e) {
					if (iconUrl !== fallbackIconUrl) {
						iconRes = await fetch(fallbackIconUrl);
					} else {
						throw e;
					}
				}

				if (!iconRes.ok) {
					throw new Error(`${iconRes.status} ${iconRes.statusText}`.trim());
				}

				const blob = await iconRes.blob();
				const dataUrl = await new Promise((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => resolve(reader.result);
					reader.onerror = () => reject(reader.error || new Error('读取图标失败'));
					reader.readAsDataURL(blob);
				});

				if (currentCount === parseInt($id('edit-modal').getAttribute('count'))) {
					$id('edit-icon').value = dataUrl;
				}
			} catch (e) {
				if (currentCount === parseInt($id('edit-modal').getAttribute('count'))) {
					notify(e, '获取图标失败');
				}
			} finally {
				if (currentCount === parseInt($id('edit-modal').getAttribute('count'))) {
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
		myNewTabWE.initSites();
		myNewTabWE.initEdit();
	},
	
	//初始化选项事件
	confListener: () => {
		$id('config-default').addEventListener('click', () => {
			if (confirm('是否恢复默认选项？')) {
				myNewTabWE.config = { ...DEFAULT_CONFIG.config };
				myNewTabWE.setStorage(true);
				myNewTabWE.initConf();   //重新初始化选项
			}
		});
		$id('newtab-open').addEventListener('click', e => {
			myNewTabWE.config.newTabOpen = e.target.checked;
			myNewTabWE.setStorage(true);
		});
		$id('bing-max-history').addEventListener('change', e => {
			myNewTabWE.config.bingMaxHistory = e.target.value;
			myNewTabWE.setStorage(true);
		});
		$id('UHD').addEventListener('click', () => {
			myNewTabWE.config.useBigImage = 2;
			myNewTabWE.setStorage(true);
		});
		$id('1920').addEventListener('click', () => {
			myNewTabWE.config.useBigImage = 1;
			myNewTabWE.setStorage(true);
		});
		$id('1366').addEventListener('click', () => {
			myNewTabWE.config.useBigImage = 0;
			myNewTabWE.setStorage(true);
		});
		$id('auto-change').addEventListener('click', e => {
			myNewTabWE.config.autoChange = e.target.checked;
			myNewTabWE.setStorage(true);
		});
		$id('auto-download').addEventListener('click', e => {
			myNewTabWE.config.autoDownload = e.target.checked;
			myNewTabWE.setStorage(true);
		});
		$id('download-dir').addEventListener('change', e => {
			myNewTabWE.config.downloadDir = e.target.value;
			myNewTabWE.setStorage(true);
		});
		$id('user-image').addEventListener('click', e => {
			myNewTabWE.config.userImage = e.target.checked;
			myNewTabWE.setStorage(true);
		});
		$id('image-upload').addEventListener('click', () => {
			upload.value = '';
			upload.setAttribute('accept', 'image/*');
			upload.onchange = () => {
				if (!upload.files?.length) {
					return;
				}
				let reader = new FileReader();
				reader.onload = () => {
					$id('user-image-src').value = myNewTabWE.config.userImageSrc = reader.result;
					myNewTabWE.setStorage(true);
				};
				reader.readAsDataURL(upload.files[0]);
			};
			upload.click();
		});
		$id('user-image-src').addEventListener('change', e => {
			myNewTabWE.config.userImageSrc = e.target.value;
			myNewTabWE.setStorage(true);
		});
		$id('title').addEventListener('change', e => {
			myNewTabWE.config.title = e.target.value;
			myNewTabWE.setStorage(true);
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
				myNewTabWE.setStorage();
				node.parentNode.insertBefore(node, node.previousElementSibling);
				node.scrollIntoView({behavior: 'smooth', block: 'start'});
			}
		});
		node.querySelector('.group-down').addEventListener('click', () => {
			let index = myNewTabWE.sites.indexOf(group);
			if (index + 1 < myNewTabWE.sites.length) {   //不是最后一个
				myNewTabWE.sites[index + 1] = myNewTabWE.sites.splice(index, 1, myNewTabWE.sites[index + 1])[0];
				myNewTabWE.setStorage();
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
				myNewTabWE.setStorage();
				let node = myNewTabWE.buildTr(site, group.list, row.cloneNode(true));
				table.appendChild(node);
				node.scrollIntoView({behavior: 'smooth', block: 'end'});   //与滚动区的可视区域的底端对齐
			}, () => {});
		});
		node.querySelector('.group-rename').addEventListener('click', () => {
			let name = prompt('请输入分组名', group.name);
			if (name != null) {
				group.name = name;
				myNewTabWE.setStorage();
				node.querySelector('.group-name').textContent = group.name;
			}
		});
		node.querySelector('.group-delete').addEventListener('click', () => {
			myNewTabWE.sites.splice(myNewTabWE.sites.indexOf(group), 1);
			myNewTabWE.setStorage();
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
			img = node.querySelector('.row-icon img'),
			url = node.querySelector('.row-url');
		title.textContent = title.title = site.title;
		img.src = img.title = site.icon ? site.icon : '../image/default.svg';
		url.textContent = url.title = site.url;
		node.querySelector('.row-up').addEventListener('click', () => {
			let index = list.indexOf(site);
			if (index) {   //不是第一个
				list[index - 1] = list.splice(index, 1, list[index - 1])[0];
				myNewTabWE.setStorage();
				node.parentNode.insertBefore(node, node.previousElementSibling);
			}
		});
		node.querySelector('.row-down').addEventListener('click', () => {
			let index = list.indexOf(site);
			if (index + 1 < list.length) {   //不是最后一个
				list[index + 1] = list.splice(index, 1, list[index + 1])[0];
				myNewTabWE.setStorage();
				node.parentNode.insertBefore(node.nextElementSibling, node);
			}
		});
		node.querySelector('.row-edit').addEventListener('click', () => {
			myNewTabWE.editSite(site).then(() => {
				title.textContent = title.title = site.title;
				img.src = img.title = site.icon || '../image/default.svg';
				url.textContent = url.title = site.url;
				myNewTabWE.setStorage();
			}, () => {});
		});
		node.querySelector('.row-delete').addEventListener('click', () => {
			list.splice(list.indexOf(site), 1);
			myNewTabWE.setStorage();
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
				$id('edit-modal').setAttribute('count', parseInt($id('edit-modal').getAttribute('count')) + 1);
				resolve();
			};
			$id('edit-cancel').onclick = () => {
				$id('edit-modal').style.display = 'none';
				$id('edit-modal').setAttribute('count', parseInt($id('edit-modal').getAttribute('count')) + 1);
				reject();
			};
			$id('edit-modal').style.display = 'flex';
			$id('edit-title').focus();
		});
	}
};

myNewTabWE.getStorage().then(myNewTabWE.init, () => {});
