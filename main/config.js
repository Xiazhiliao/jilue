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
