import { lib, game, ui, get, ai, _status } from "../../../noname.js";
let block = {
		viewChangelog: {
			clear: true,
			name: "点击查看更新公告",
			onclick() {
				game.closeMenu();
				const extname = "极略",
					dialog = ui.create.dialog();
				dialog.classList.add("fullwidth");
				dialog.classList.add("fullheight");
				dialog.add(ui.create.div(".placeholder"));
				const controls = ui.controls.slice();
				if (controls.length > 0) controls.forEach(i => i.hide());
				const closeButton = ui.create.div(".menubutton.round", '<span style="font-size:22px;">×</span>', dialog, () => {
					dialog.close();
					if (controls.length > 0) controls.forEach(i => i.show());
				});
				closeButton.style.top = "40px";
				closeButton.style.left = "calc(100% - 155px)";
				dialog.add(`${extname} ${lib.extensionPack[extname].version} 更新公告`);
				dialog.add(ui.create.div(".placeholder"));
				const changeLogList = _status.jlsg_changelog;
				if (!changeLogList?.length) {
					dialog.addText("暂无更新公告");
				} else {
					changeLogList.forEach(item => {
						switch (item.type) {
							case "text": {
								const list = Array.isArray(item.data) ? item.data : [item.data];
								if (item.addText) {
									list.forEach(value => dialog.addText(value));
								} else {
									list.forEach(value => {
										const li = document.createElement("li");
										li.innerHTML = value;
										li.style.textAlign = item.textAlign || "center";
										dialog.content.appendChild(li);
									});
								}
								break;
							}
							case "players":
								dialog.addSmall([item.data, "character"]);
								dialog.classList.add("forcebutton");
								dialog.classList.add("withbg");
								break;
							case "cards":
								dialog.addSmall([item.data.map(value => [get.translation(get.type(value)), "", value]), "vcard"]);
								dialog.classList.add("forcebutton");
								dialog.classList.add("withbg");
								break;
							default:
								return;
						}
					});
				}
				dialog.open();
			},
		},
		checkUpdate: {
			clear: true,
			name: '<button type="button">检查扩展更新</button>',
			async onclick() {
				if (this.textContent !== "检查扩展更新") return;
				const extname = "极略",
					repo = "Xiazhiliao/jilue",
					branch = "PR-Branch",
					apiBase = `https://api.github.com/repos/${repo}`,
					rawBase = `https://raw.githubusercontent.com/${repo}/${branch}`,
					extDir = `extension/${extname}`,
					tempDir = `${extDir}/update_temp`,
					backupDir = `${extDir}/update_backup`,
					stateKey = `extension_${extname}_update_state`,
					commitKey = `extension_${extname}_update_commit`,
					manifestKey = `extension_${extname}_update_manifest`;
				//忽略用户自定义皮肤与更新临时目录，避免清理时被误删
				const shouldIgnore = path => [".git", "update_temp", "update_backup"].includes(path) || path.startsWith(".git/") || path.startsWith("skin/") || path.startsWith("update_temp/") || path.startsWith("update_backup/");
				const resetButton = () => {
					this.innerHTML = '<button type="button">检查扩展更新</button>';
				};
				const saveState = async state => {
					lib.config[stateKey] = state;
					await game.promises.saveConfig(stateKey, state);
				};
				const ensureDirByFile = async (base, file) => {
					const parts = file.split("/");
					parts.pop();
					if (parts.length) await game.promises.ensureDirectory(`${base}/${parts.join("/")}`);
				};
				const listFiles = async dir => {
					const result = [];
					const walk = async current => {
						const [folders, files] = await game.promises.getFileList(current);
						for (const file of files) result.push(`${current}/${file}`.replace(`${dir}/`, ""));
						for (const folder of folders) await walk(`${current}/${folder}`);
					};
					try {
						await walk(dir);
					} catch (e) {
						if (e && (e.code === "ENOENT" || /not\s*found/i.test(String(e.message)))) return [];
						throw e;
					}
					return result;
				};
				const removeDirSafe = dir => game.promises.removeDir(dir).catch(() => {});
				const copyFiles = async (fromDir, toDir, files) => {
					for (const file of files) {
						const data = await game.promises.readFile(`${fromDir}/${file}`);
						await ensureDirByFile(toDir, file);
						await game.promises.writeFile(data, file.includes("/") ? `${toDir}/${file.split("/").slice(0, -1).join("/")}` : toDir, file.split("/").pop());
					}
				};
				const fetchJson = async (url, label) => {
					const res = await fetch(url, { cache: "no-store" });
					if (!res.ok) throw new Error(`获取${label}失败（HTTP ${res.status}）`);
					return res.json();
				};
				//将commit的ISO时间转换为东八区时间文本
				const formatCommitTime = date => {
					const value = new Date(date);
					if (isNaN(value.getTime())) return String(date || "");
					const parts = new Intl.DateTimeFormat("zh-CN", {
						timeZone: "Asia/Shanghai",
						year: "numeric",
						month: "2-digit",
						day: "2-digit",
						hour: "2-digit",
						minute: "2-digit",
						second: "2-digit",
						hour12: false,
					}).formatToParts(value);
					const time = Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, part.value]));
					return `${time.year}/${time.month}/${time.day} ${time.hour}:${time.minute}:${time.second}`;
				};
				//计算Git blob对象的SHA-1，用于校验下载文件的完整性；不支持WebCrypto时跳过校验
				const gitBlobSha = async data => {
					if (!globalThis.crypto?.subtle) return null;
					const header = new TextEncoder().encode(`blob ${data.byteLength}\0`);
					const buffer = new Uint8Array(header.byteLength + data.byteLength);
					buffer.set(header, 0);
					buffer.set(new Uint8Array(data), header.byteLength);
					const digest = await globalThis.crypto.subtle.digest("SHA-1", buffer);
					return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
				};
				//带commit列表的更新确认框
				const confirmUpdateWithCommits = (title, commits) =>
					new Promise(resolve => {
						const mask = ui.create.div(ui.window);
						mask.style.position = "absolute";
						mask.style.left = "0";
						mask.style.top = "0";
						mask.style.width = "100%";
						mask.style.height = "100%";
						mask.style.background = "rgba(0,0,0,0.5)";
						mask.style.zIndex = 1145141919809;
						const dialog = ui.create.div(mask);
						dialog.style.position = "absolute";
						dialog.style.left = "50%";
						dialog.style.top = "50%";
						dialog.style.transform = "translate(-50%, -50%)";
						dialog.style.width = "min(720px, 90%)";
						dialog.style.maxHeight = "80%";
						dialog.style.display = "flex";
						dialog.style.flexDirection = "column";
						dialog.style.gap = "12px";
						dialog.style.padding = "16px";
						dialog.style.boxSizing = "border-box";
						dialog.style.background = "rgba(0,0,0,0.85)";
						dialog.style.borderRadius = "12px";
						dialog.style.color = "white";
						const titleDiv = ui.create.div(dialog);
						titleDiv.style.position = "relative";
						titleDiv.style.textAlign = "center";
						titleDiv.style.fontSize = "22px";
						titleDiv.innerHTML = title;
						const infoDiv = ui.create.div(dialog);
						infoDiv.style.position = "relative";
						infoDiv.style.textAlign = "center";
						infoDiv.style.fontSize = "15px";
						infoDiv.style.opacity = "0.8";
						infoDiv.textContent = `本次更新包含 ${commits.length} 条commit（按时间从新到旧排列）`;
						const listDiv = ui.create.div(dialog);
						listDiv.style.position = "relative";
						listDiv.style.flex = "1";
						listDiv.style.minHeight = "0";
						listDiv.style.overflowY = "auto";
						listDiv.style.display = "flex";
						listDiv.style.flexDirection = "column";
						listDiv.style.gap = "10px";
						listDiv.style.padding = "8px 4px";
						listDiv.style.borderTop = "1px solid rgba(255,255,255,0.25)";
						listDiv.style.borderBottom = "1px solid rgba(255,255,255,0.25)";
						commits.forEach(commit => {
							const item = ui.create.div(listDiv);
							item.style.position = "relative";
							item.style.padding = "8px 12px";
							item.style.border = "1px solid #999";
							item.style.borderRadius = "8px";
							item.style.background = "rgba(0,0,0,0.35)";
							const head = ui.create.div(item);
							head.style.position = "relative";
							head.style.display = "flex";
							head.style.flexWrap = "wrap";
							head.style.alignItems = "baseline";
							head.style.gap = "8px";
							const time = ui.create.div(head);
							time.style.position = "relative";
							time.style.fontSize = "14px";
							time.style.opacity = "0.75";
							time.style.whiteSpace = "nowrap";
							time.textContent = formatCommitTime(commit.commit?.committer?.date || commit.commit?.author?.date);
							const name = ui.create.div(head);
							name.style.position = "relative";
							name.style.fontSize = "17px";
							name.style.fontWeight = "bold";
							name.style.wordBreak = "break-word";
							name.textContent = String(commit.commit?.message || "（无标题）").split("\n")[0];
							const body = String(commit.commit?.message || "")
								.split("\n")
								.slice(1)
								.join("\n")
								.trim();
							if (body) {
								const desc = ui.create.div(item);
								desc.style.position = "relative";
								desc.style.marginTop = "6px";
								desc.style.fontSize = "14px";
								desc.style.whiteSpace = "pre-wrap";
								desc.style.wordBreak = "break-word";
								desc.style.opacity = "0.9";
								desc.textContent = body;
							}
						});
						const buttons = ui.create.div(dialog);
						buttons.style.position = "relative";
						buttons.style.display = "flex";
						buttons.style.justifyContent = "center";
						buttons.style.gap = "16px";
						const createButton = (text, background) => {
							const button = ui.create.div(buttons);
							button.style.position = "relative";
							button.style.padding = "8px 24px";
							button.style.borderRadius = "8px";
							button.style.background = background;
							button.style.color = "white";
							button.style.fontSize = "18px";
							button.style.cursor = "pointer";
							button.style.userSelect = "none";
							button.innerHTML = text;
							return button;
						};
						const close = result => {
							document.removeEventListener("keydown", onKeyDown);
							dialog.remove();
							mask.remove();
							resolve(result);
						};
						const onKeyDown = e => {
							if (e.key === "Escape") close(false);
						};
						createButton("安装仓库版本", "#4caf50").onclick = () => close(true);
						createButton("取消", "#777").onclick = () => close(false);
						document.addEventListener("keydown", onKeyDown);
						mask.onclick = () => close(false);
						dialog.onclick = e => e.stopPropagation();
					});
				try {
					this.textContent = "检查更新中...";
					const headCommit = await fetchJson(`${apiBase}/commits?sha=${branch}&per_page=1`, "远程提交信息");
					const remoteHead = Array.isArray(headCommit) && headCommit[0]?.sha;
					if (!remoteHead) throw new Error("远程提交信息无效");
					const remoteInfo = await fetchJson(`${rawBase}/info.json?t=${Date.now()}`, "远程info.json");
					if (!remoteInfo || typeof remoteInfo !== "object" || Array.isArray(remoteInfo)) throw new Error("远程info.json数据无效");
					const localSha = lib.config[commitKey] || "";
					const localVersion = lib.extensionPack[extname]?.version || "";
					const isLatest = localSha ? localSha === remoteHead : Boolean(remoteInfo.version) && remoteInfo.version === localVersion;
					let newCommits = [],
						compareData = null;
					if (!isLatest && localSha) {
						this.textContent = "获取更新内容中...";
						try {
							compareData = await fetchJson(`${apiBase}/compare/${localSha}...${remoteHead}`, "更新对比信息");
							newCommits = Array.isArray(compareData.commits) ? compareData.commits : [];
						} catch (e) {
							//对比信息获取失败时退化为普通确认框，不影响更新
							console.warn(e);
						}
					}
					let confirmed;
					if (newCommits.length) {
						confirmed = await confirmUpdateWithCommits("检测到仓库有更新，是否安装仓库版本？", newCommits);
					} else {
						confirmed = confirm(["当前扩展已是最新版本，是否重新安装扩展？", "检测到仓库有更新，是否安装仓库版本？"][isLatest ? 0 : 1]);
					}
					if (!confirmed) {
						resetButton();
						return;
					}
					this.textContent = "获取文件列表中...";
					const treeData = await fetchJson(`${apiBase}/git/trees/${remoteHead}?recursive=1`, "远程文件列表");
					const remoteTree = (Array.isArray(treeData.tree) ? treeData.tree : []).filter(item => item.type === "blob" && !shouldIgnore(item.path));
					if (!remoteTree.length) throw new Error("远程文件列表为空");
					const remoteMap = new Map(remoteTree.map(item => [item.path, item.sha]));
					const manifest = lib.config[manifestKey];
					const hasManifest = manifest && typeof manifest === "object" && !Array.isArray(manifest) && Object.keys(manifest).length > 0;
					let needDownload = [];
					if (hasManifest) {
						for (const [path, sha] of remoteMap) {
							if (manifest[path] !== sha) needDownload.push(path);
						}
					} else if (compareData && Array.isArray(compareData.files)) {
						for (const file of compareData.files) {
							if (remoteMap.has(file.filename)) needDownload.push(file.filename);
						}
					} else {
						needDownload = [...remoteMap.keys()];
					}
					//每次更新都重新写入info.json，版本号不变时也能刷新本地记录
					if (!needDownload.includes("info.json") && remoteMap.has("info.json")) needDownload.push("info.json");
					const localFiles = (await listFiles(extDir)).filter(path => !shouldIgnore(path));
					const deletedFiles = localFiles.filter(path => !remoteMap.has(path));
					await saveState({
						stage: "downloading",
						time: Date.now(),
						sha: remoteHead,
					});
					await removeDirSafe(tempDir);
					await removeDirSafe(backupDir);
					await game.promises.createDir(tempDir);
					//先下载到临时目录，并按Git blob SHA校验
					for (let i = 0; i < needDownload.length; i++) {
						const file = needDownload[i];
						const dir = file.split("/").slice(0, -1).join("/");
						const targetDir = dir ? `${tempDir}/${dir}` : tempDir;
						await ensureDirByFile(tempDir, file);
						this.textContent = `正在下载：${file} (${i + 1}/${needDownload.length})`;
						const url = `${rawBase}/${file.split("/").map(encodeURIComponent).join("/")}?t=${Date.now()}`;
						const res = await fetch(url, { cache: "no-store" });
						if (!res.ok) throw new Error(`下载失败：${file}`);
						const data = await res.arrayBuffer();
						const actual = await gitBlobSha(data);
						if (actual && actual !== remoteMap.get(file)) throw new Error(`文件校验失败：${file}`);
						await game.promises.writeFile(data, targetDir, file.split("/").pop());
					}
					this.textContent = "下载完毕，校验临时目录中...";
					const tempInfo = JSON.parse(await game.promises.readFileAsText(`${tempDir}/info.json`));
					if (!tempInfo || typeof tempInfo !== "object" || tempInfo.version !== remoteInfo.version) throw new Error("临时目录info.json校验失败");
					await saveState({
						stage: "installing",
						time: Date.now(),
						sha: remoteHead,
					});
					this.textContent = "校验完毕，备份旧扩展中...";
					await game.promises.createDir(backupDir);
					for (const file of [...new Set([...needDownload, ...deletedFiles])]) {
						try {
							const data = await game.promises.readFile(`${extDir}/${file}`);
							await ensureDirByFile(backupDir, file);
							await game.promises.writeFile(data, file.includes("/") ? `${backupDir}/${file.split("/").slice(0, -1).join("/")}` : backupDir, file.split("/").pop());
						} catch (e) {}
					}
					this.textContent = "备份完毕，载入新内容中...";
					await copyFiles(tempDir, extDir, needDownload);
					for (const file of deletedFiles) {
						if (file === "info.json") continue;
						await game.promises.removeFile(`${extDir}/${file}`).catch(() => {});
					}
					this.textContent = "载入完毕，缓存清理中...";
					await removeDirSafe(tempDir);
					await removeDirSafe(backupDir);
					lib.config[commitKey] = remoteHead;
					lib.config[manifestKey] = Object.fromEntries(remoteMap);
					await game.promises.saveConfig(commitKey, remoteHead);
					await game.promises.saveConfig(manifestKey, lib.config[manifestKey]);
					delete lib.config[stateKey];
					await game.promises.saveConfig(stateKey);
					this.textContent = "扩展更新完成";
					alert("扩展更新完成！\n\n即将重启游戏");
					game.reload();
				} catch (e) {
					console.error(e);
					this.textContent = "扩展更新失败";
					const state = lib.config[stateKey];
					if (state && state.stage === "installing") {
						try {
							const backupFiles = await listFiles(backupDir);
							await copyFiles(backupDir, extDir, backupFiles);
						} catch (restoreError) {
							console.error(restoreError);
						}
					}
					await removeDirSafe(tempDir);
					alert(`更新失败：\n${e.message || e}`);
					resetButton();
				}
			},
		},
		characterList: {
			name: "极略将池",
			intro: "将本扩展检索武将的范围限制在标风+极略范围内",
			init: false,
		},
		srlose: {
			name: "srlose",
			intro: "是否要求SR武将弃置技能",
			init: true,
		},
		qsRelic: {
			name: "七杀宝物特殊规则",
			intro: "锁定技，当你同时装备了七杀宝物、进攻马与防御马时，你选择将你装备区中的一张坐骑或七杀宝物置入弃牌堆。",
			init: false,
		},
		old_jlsg_qs: {
			name: "老版本七杀包卡牌",
			intro: "将部分卡牌效果及描述回退到官方版本（6.7.8）以前",
			init: false,
		},
		syRefactor: {
			name: "魔势力重构",
			intro: "将非挑战模式下的三英武将势力变更为魔势力，名字还原，将非暴怒武将设置为AI禁选",
			init: false,
		},
		jlsg_identity_music_image: {
			name: "身份模式背景＆音乐",
			init: false,
		},
		jlsg_boss_music_image: {
			name: "挑战模式背景＆音乐",
			init: false,
		},
		jlsg_zhuBuff: {
			name: "极略主公buff",
			intro: "极略武将做主公时从三个随机极略主公技中选择并获得一个",
			init: false,
		},
		jlsg_disableSkill: {
			name: "失效技能时机",
			intro: "开启后SP神赵云，神周泰，魔孟获的负面效果中将包含失效技能",
			init: false,
			onclick(item) {
				alert("该功能并未测试联机或AI是否适用\n出bug概不由@虫豸负责\n出事请找@时机已到，今日起兵");
				game.saveExtensionConfig("极略", "jlsg_disableSkill", item);
			},
		},
		oldCharacterReplace: {
			clear: true,
			name: "<li>技能替换（点击后折叠）▽",
			onclick() {
				if (lib.config.oldCharacterReplace == undefined) {
					lib.config.oldCharacterReplace = [];
					let nextSibling = this.nextSibling;
					while (!get.plainText(nextSibling.innerHTML).includes("debug")) {
						lib.config.oldCharacterReplace.push(nextSibling);
						nextSibling = nextSibling.nextSibling;
					}
					this.innerHTML = "<li>技能替换（点击后展开）▷";
					lib.config.oldCharacterReplace.forEach(function (element) {
						element.hide();
					});
				} else {
					this.innerHTML = "<li>技能替换（点击后折叠）▽";
					lib.config.oldCharacterReplace.forEach(function (element) {
						element.show();
					});
					delete lib.config.oldCharacterReplace;
				}
			},
		},
	},
	oldCharacterReplace = {
		sr: {
			jlsgsr_diaochan: {
				name: "SR貂蝉",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_diaochan", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_diaochan");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_diaochan")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_diaochan");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_machao: {
				name: "SR马超",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_machao", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_machao");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_machao")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_machao");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_xuzhu: {
				name: "SR许褚",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_xuzhu", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_xuzhu");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_xuzhu")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_xuzhu");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_sunshangxiang: {
				name: "SR孙尚香",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_sunshangxiang", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_sunshangxiang");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_sunshangxiang")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_sunshangxiang");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_guanyu: {
				name: "SR关羽",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_guanyu", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_guanyu");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_guanyu")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_guanyu");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_xiahoudun: {
				name: "SR夏侯惇",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_xiahoudun", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_xiahoudun");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_xiahoudun")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_xiahoudun");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_ganning: {
				name: "SR甘宁",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
					2: "二代",
				},
				jlsg_upgrade: true,
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_ganning", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_ganning");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_ganning")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_ganning");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_zhugeliang: {
				jlsg_upgrade: true,
				name: "SR诸葛亮",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_zhugeliang", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_zhugeliang");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_zhugeliang")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_zhugeliang");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_simayi: {
				jlsg_upgrade: true,
				name: "SR司马懿",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_simayi", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_simayi");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_simayi")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_simayi");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_caocao: {
				jlsg_upgrade: true,
				name: "SR曹操",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
					2: "二代",
					3: "三代",
				},
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_caocao", item);
					if (item == "false" || Number(item) > 3) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_caocao");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_caocao")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_caocao");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_guojia: {
				name: "SR郭嘉",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsr_huanggai: {
				name: "SR黄盖",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsr_luxun: {
				name: "SR陆逊",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsr_liubei: {
				jlsg_upgrade: true,
				name: "SR刘备",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_liubei", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_liubei");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_liubei")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_liubei");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_sunquan: {
				jlsg_upgrade: true,
				name: "SR孙权",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_sunquan", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_sunquan");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_sunquan")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_sunquan");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
			jlsgsr_lvbu: {
				jlsg_upgrade: true,
				name: "SR吕布",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
				onclick(item) {
					game.saveExtensionConfig("极略", "jlsgsr_lvbu", item);
					if (item == "false" || Number(item) > 1) {
						let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
						upgradeList.add("jlsgsr_lvbu");
						game.saveExtensionConfig("极略", "upgradeList", upgradeList);
					} else {
						if (game.getExtensionConfig("极略", "upgradeList")?.includes("jlsgsr_lvbu")) {
							let upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
							upgradeList.remove("jlsgsr_lvbu");
							game.saveExtensionConfig("极略", "upgradeList", upgradeList);
						}
					}
				},
			},
		},
		sk: {
			jlsgsk_zuoci: {
				name: "SK左慈",
				intro: "开启后“千幻”会在展示武将牌前进行一次自由选将，将选择结果传入展示的武将牌（占用展示数量）",
				init: false,
			},
			jlsgsk_xiahoushi: {
				name: "Sk夏侯氏",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsk_guansuo: {
				name: "SK关索",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsk_jiangwei: {
				name: "SP姜维",
				intro: "修改[才遇]",
				init: "false",
				item: {
					false: "关闭",
					character: "全扩",
					skills: "全部技能",
					all: "全都要",
				},
			},
			jlsgsk_sundeng: {
				name: "SK孙登",
				init: "false",
				item: {
					false: "最新",
					xiaoas: "谷歌",
				},
			},
			jlsgsk_wanniangongzhu: {
				name: "SK万年公主",
				intro: "“极略”为极略官方版本[兴汉]<br>“无名杀”为加强版本[兴汉]<br>“谷歌”为[兴汉]魔改版本",
				init: "false",
				item: {
					false: "极略",
					xiaoas: "谷歌",
					noname: "无名杀",
				},
			},
			jlsgsk_wenyang: {
				name: "SK文鸯",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsk_lvlingqi: {
				name: "SK吕玲绮",
				init: "false",
				item: {
					false: "最新",
					xiaoas: "谷歌",
				},
			},
		},
		soul: {
			jlsgsoul_sp_zhangliao: {
				name: "SP神张辽",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_caocao: {
				name: "SK神曹操",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_dianwei: {
				name: "SK神典韦",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_diaochan: {
				name: "SK神貂蝉",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_huangyueying: {
				name: "SK神黄月英",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_huanggai: {
				name: "SK神黄盖",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_jiaxu: {
				name: "SK神贾诩",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_liubei: {
				name: "SK神刘备",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_lvmeng: {
				name: "SK神吕蒙",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_lvbu: {
				name: "SK神吕布",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_sunquan: {
				name: "SK神孙权",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_simayi: {
				name: "SK神司马懿",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_zhangjiao: {
				name: "SK神张角",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_sp_zhangjiao: {
				name: "SP神张角",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_zhangfei: {
				name: "SK神张飞",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_guojia: {
				name: "SK神郭嘉",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_ganning: {
				name: "SK神甘宁",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
					2: "二代",
				},
			},
			jlsgsoul_xiahoudun: {
				name: "SK神夏侯惇",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_zhangliao: {
				name: "SK神张辽",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsoul_sp_zhugeliang: {
				name: "SP神诸葛亮",
				init: "false",
				intro: "“极略”为极略官方版本[妖智]<br>“无名杀”为全扩版本[妖智]",
				item: {
					false: "极略",
					noname: "无名杀",
				},
			},
		},
		sy: {
			jlsgsy_weiyan: {
				name: "嗜血狂狼[魏延]",
				init: "false",
				item: {
					false: "最新",
					1: "一代",
				},
			},
			jlsgsy_caifuren: {
				name: "蛇蝎美人[蔡夫人]",
				init: "false",
				item: {
					false: "最新",
					xiaoas: "谷歌",
				},
			},
		},
	};
for (let packName in oldCharacterReplace) {
	const info = oldCharacterReplace[packName];
	const nameList = Object.keys(info).sort((a, b) => {
		let nameA = info[a].name,
			nameB = info[b].name;
		return nameA.localeCompare(nameB);
	});
	for (let name of nameList) {
		block[name] = info[name];
	}
}
block = {
	...block,
	debug: {
		name: "<span style='color:#808080'>debug</span>",
		intro: "禁用所有其他武将包 <span style='color:#FF0000'>测试用！</span>",
		init: false,
	},
};
export let config = block;
