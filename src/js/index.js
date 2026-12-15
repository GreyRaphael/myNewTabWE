/**************************************************
*	myNewTabWE by sakuyaa.
*
*	https://github.com/sakuyaa/
**************************************************/
'use strict';

let myNewTabWE = {
	bingIndex: 0,   //Bing图片历史天数
	isCheckingUpdate: false,
	config: {},
	sites: [],
	css: {
		index: ''
	},
	
	//获取参数
	getStorage: async () => {
		try {
			const storage = await getStoredData();
			myNewTabWE.config = storage.config;
			myNewTabWE.sites = storage.sites;
			myNewTabWE.css = storage.css;
		} catch (e) {
			notify(e, '获取myNewTabWE配置失败');
			throw e;
		}
	},
	
	//初始化css
	initCss: () => {
		if (myNewTabWE.css.index) {
			let style = document.createElement('style');
			style.appendChild(document.createTextNode(myNewTabWE.css.index));
			document.head.appendChild(style);
		} else {
			let link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = '../css/index.css';
			document.head.appendChild(link);
		}
	},
	//初始化日期
	initDate: () => {
		let date = Solar.getSolar(new Date());
		$id('solar-date').textContent = date.date;
		$id('solar-festival').textContent = date.festival;
		$id('solar-holiday').textContent = date.holiday;
		date = Lunar.getLunar(new Date());
		$id('lunar-date').textContent = date.date;
		$id('lunar-festival').textContent = date.festival;
		$id('lunar-holiday').textContent = date.holiday;
	},
	//初始化导航网址
	initSite: () => {
		let table = $id('navtable');
		for (let list of myNewTabWE.sites) {
			if (list.name?.toLowerCase() == 'yooo') {   //神秘的代码
				let yooo = myNewTabWE.buildTr(list);
				yooo.setAttribute('hidden', 'hidden');
				yooo.setAttribute('name', 'yooo');
				table.appendChild(yooo);
			} else {
				table.appendChild(myNewTabWE.buildTr(list));
			}
		}
	},
	//初始化监听器
	initListener: () => {
		//神秘的代码
		addEventListener('keydown', e => {
			if ((e.key.toLowerCase() == 'q') && e.ctrlKey) {
				for (let yooo of document.getElementsByName('yooo')) {
					yooo.removeAttribute('hidden');
				}
			}
		});
		addEventListener('keyup', () => {
			for (let yooo of document.getElementsByName('yooo')) {
				yooo.setAttribute('hidden', 'hidden');
			}
		});
		
		$id('download').addEventListener('click', e => {
			e.preventDefault();
			let imageSrc = localStorage.getItem('imageSrc');
			let imageName = localStorage.getItem('imageName') || 'bing.jpg';
			if (imageSrc) {
				myNewTabWE.downloadWallpaper(imageSrc, imageName);
			}
		});
		
		$id('change').addEventListener('click', e => {
			e.preventDefault();
			if (myNewTabWE.isNewDate()) {
				myNewTabWE.bingIndex = 0;   //过0点重新获取
			} else {
				myNewTabWE.bingIndex++;
			}
			myNewTabWE.getBingImage();
		});
		
		//自动判断并切换日期和壁纸
		let lastCheckTime = new Date();
		const checkDailyUpdate = async () => {
			if (myNewTabWE.isCheckingUpdate) {
				return;
			}
			myNewTabWE.isCheckingUpdate = true;
			try {
				let now = new Date();
				if (now.getDate() != lastCheckTime.getDate()) {   //第二天
					lastCheckTime = now;
					myNewTabWE.initDate();
				}
				if (!myNewTabWE.config.userImage && myNewTabWE.config.autoChange && myNewTabWE.isNewDate()) {
					await myNewTabWE.delay(9876);   //延迟获取避免刚唤醒后没有网络
					myNewTabWE.bingIndex = 0;
					await myNewTabWE.getBingImage();
				}
			} finally {
				myNewTabWE.isCheckingUpdate = false;
			}
		};
		setInterval(checkDailyUpdate, 60000);
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden) {
				checkDailyUpdate();
			}
		});
	},
	//初始化背景图片
	initImage: () => {
		if (myNewTabWE.config.userImage) {   //使用自定义壁纸
			document.body.style.backgroundImage = `url("${myNewTabWE.config.userImageSrc}")`;
			$id('download').setAttribute('hidden', 'hidden');
		} else {
			let imageSrc = localStorage.getItem('imageSrc');
			if (imageSrc) {
				document.body.style.backgroundImage = `url("${imageSrc}")`;
				if (myNewTabWE.config.autoChange && myNewTabWE.isNewDate()) {
					myNewTabWE.getBingImage();   //过0点重新获取
				}
			} else {
				myNewTabWE.getBingImage();
			}
		}
	},
	init: () => {
		document.title = myNewTabWE.config.title;
		myNewTabWE.initCss();
		myNewTabWE.initDate();
		myNewTabWE.initSite();
		myNewTabWE.initListener();
		myNewTabWE.initImage();
	},
	
	getBingImage: async () => {
		let data, url, image;
		try {
			data = (await myNewTabWE.httpRequest(
				`https://cn.bing.com/HPImageArchive.aspx?format=js&n=1&mkt=zh-CN&idx=${myNewTabWE.bingIndex % myNewTabWE.config.bingMaxHistory}`,
				'json'
			)).images[0];
			url = 'https://cn.bing.com' + data.urlbase;
			if (myNewTabWE.config.useBigImage == 2) {
				url += '_UHD.jpg';
			} else if (myNewTabWE.config.useBigImage == 1) {
				url += '_1920x1080.jpg';
			} else if (myNewTabWE.config.useBigImage == 0) {
				url += '_1366x768.jpg';
			}
			image = await myNewTabWE.httpRequest(url, 'blob');
		} catch (e) {
			notify(e, '获取图片失败');
			return;
		}
		let reader = new FileReader();
		reader.onload = () => {
			document.body.style.backgroundImage = `url("${reader.result}")`;
			
			//保存图片和获取时间
			localStorage.setItem('lastCheckTime', Date.now());
			let imageName = data.enddate + '-' +
				data.copyright.replace(/\(.*?\)/g, '').trim()
				.replace(/(\\|\/|\*|\|)/g, '')   //Win文件名不能包含下列字符
				.replace(/:/g, '：')
				.replace(/\?/g, '？')
				.replace(/("|<|>)/g, '\'') + '.jpg';
			localStorage.setItem('imageName', imageName);
			try {
				localStorage.setItem('imageSrc', reader.result);
			} catch (e) {
				//e.name == QuotaExceededError
				//UHD壁纸可能超出localStorage限制
				localStorage.setItem('imageSrc', url);
			}
			
			//自动下载壁纸
			if (myNewTabWE.config.autoDownload) {
				let dir = sanitizeDownloadDir(myNewTabWE.config.downloadDir);
				let filename = dir ? `${dir}/${imageName}` : imageName;
				myNewTabWE.downloadWallpaper(image, filename, true);
			}
		};
		reader.readAsDataURL(image);
	},
	
	downloadWallpaper: (source, filename, overwrite = false) => {
		let isBlob = source instanceof Blob;
		let isDataUrl = typeof source === 'string' && source.startsWith('data:');
		let url = isBlob
			? URL.createObjectURL(source)
			: isDataUrl
				? URL.createObjectURL(myNewTabWE.dataURItoBlob(source))
				: source;
		let options = { filename, url };
		if (overwrite) {
			options.conflictAction = 'overwrite';   //覆盖旧文件避免出现重复文件
		}
		ext.downloads.download(options).catch(e => {
			notify(e, '下载壁纸失败');
		}).finally(() => {
			if (isBlob || isDataUrl) {
				setTimeout(() => URL.revokeObjectURL(url), 60000);
			}
		});
	},
	
	buildTr: list => {
		let tr = document.createElement('tr'),
			th = document.createElement('th'),
			td, a, img, textNode;
		
		//添加分类
		th.textContent = list.name;
		tr.appendChild(th);
		
		//添加站点
		for (let site of list.list) {
			td = document.createElement('td');
			a = document.createElement('a');
			img = document.createElement('img');
			textNode = document.createTextNode(site.title);
			
			a.setAttribute('href', site.url);
			if (myNewTabWE.config.newTabOpen) {
				a.setAttribute('target', '_blank');
			}
			img.src = site.icon ? site.icon : '../image/default.svg';
			
			a.appendChild(img);
			a.appendChild(textNode);
			td.appendChild(a);
			tr.appendChild(td);
		}
		return tr;
	},
	
	dataURItoBlob: dataURI => {
		let byteString = atob(dataURI.substring(dataURI.indexOf(',') + 1));
		let arrayBuffer = new ArrayBuffer(byteString.length);
		let array = new Uint8Array(arrayBuffer);
		for (let i = 0; i < byteString.length; i++) {
			array[i] = byteString.charCodeAt(i);
		}
		return new Blob([arrayBuffer], {type: dataURI.substring(dataURI.indexOf(':') + 1, dataURI.indexOf(';'))});
	},
	
	isNewDate: item => {
		let today = new Date();
		today.setHours(0, 0, 0);   //毫秒就不管了
		let timestamp = parseInt(localStorage.getItem(item ? item : 'lastCheckTime'));
		if (!timestamp || new Date(timestamp) < today) {
			return true;
		}
		return false;
	},
	
	delay: async time => {
		let now = new Date();
		await new Promise(resolve => setTimeout(resolve, time));
		if ((new Date()).getTime() - now.getTime() - time > 999) {
			//延迟的时间比预定的还久的话，怀疑是中间电脑睡眠了，重新延迟
			return await myNewTabWE.delay(time);
		}
	},
	
	httpRequest: async (url, type) => {
		let response = await fetch(url);
		if (!response.ok) {
			throw new Error(`${response.status} ${response.statusText}`.trim());
		}
		if (type === 'json') {
			return await response.json();
		}
		if (type === 'blob') {
			return await response.blob();
		}
		return await response.text();
	}
};

myNewTabWE.getStorage().then(myNewTabWE.init, () => {});
