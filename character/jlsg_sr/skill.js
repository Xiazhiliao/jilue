import { lib, game, ui, get, ai, _status } from "../../../../noname.js";

/** @type { importCharacterConfig['skill'] } */
const skills = {
	//SR武将规则
	_jlsgsr_upgrade: {
		charlotte: true,
		ruleSkill: true,
		unique: true,
		trigger: {
			global: "gameStart",
			player: ["enterGame", "changeCharacterAfter"],
		},
		filter(event, player) {
			if (get.itemtype(player) != "player") {
				return false;
			}
			const nameList = get.nameList(player),
				upgradeList = game.getExtensionConfig("极略", "upgradeList") || [];
			upgradeList.addArray(get.info("_jlsgsr_upgrade").originUpgradeList);
			return nameList.some(name => name.startsWith("jlsgsr_") && upgradeList.includes(name));
		},
		forced: true,
		popup: false,
		//因为以前的突破将都有旧版本，用config控制突破列表，SR小乔开始没有旧版本，所以单独列表
		originUpgradeList: ["jlsgsr_xiaoqiao", "jlsgsr_huaxiong"],
		async content(event, trigger, player) {
			const nameList = get.nameList(player),
				upgradeList = game.getExtensionConfig("极略", "upgradeList") || [],
				{ originUpgradeList, upgradeContent } = get.info(event.name);
			upgradeList.addArray(originUpgradeList);
			const { createList } = get.info("_jlsgsr_upgrade");
			for (const name of nameList) {
				if (!name.startsWith("jlsgsr_")) {
					continue;
				}
				if (upgradeList.includes(name)) {
					if (_status._jlsgsr_upgrade?.[player.playerid]?.[name]) {
						continue;
					}
					let info = [false, false, false, false],
						choiceList = [...Object.keys(upgradeContent[name]), "技能突破", "携带所有技能"];
					if (!game.getExtensionConfig("极略", "srlose")) {
						info = info.slice(0, -1);
						choiceList = choiceList.slice(0, -1);
					}
					game.broadcastAll(function (player) {
						_status._jlsgsr_upgrade ??= {};
						_status._jlsgsr_upgrade[player.playerid] ??= {};
						_status._jlsgsr_upgrade[player.playerid].other ??= {};
					}, player);
					//非强制突破，非顺次选择
					const upgrade = await player
						.chooseButton([1, 4], [`请选择${get.translation(name)}的突破`, [choiceList.map((item, i) => [i, item]), "textbutton"]])
						.set("ai", button => true)
						.forResult();
					if (upgrade?.bool) {
						const choice = upgrade.links;
						event.info = info;
						if (choice.includes(0)) {
							await upgradeContent[name][choiceList[0]](event, player, 0);
						}
						if (choice.includes(1)) {
							await upgradeContent[name][choiceList[1]](event, player, 1);
						}
						if (choice.includes(2)) {
							info[2] = true;
							const skills = createList(name);
							game.broadcastAll(
								function (player, skills) {
									for (let i of skills) {
										_status._jlsgsr_upgrade[player.playerid].other[i] = true;
									}
								},
								player,
								skills
							);
						}
						if (choice.includes(3)) {
							info[3] = true;
						}
						//将结果广播
						/*_status_jlsgsr_upgrade = {
								//角色id
								"player.playerid": {
									//武将名：[第一次突破, 第二次突破, 第三次突破(技能突破), 第四次突破(携带所有技能)]
									characterName: [false, false, false, false],
									
									//突破技能单独存储
									other:{
										skill:Boolean,
									},
								},
							}*/
						game.broadcastAll(
							function (player, name, info) {
								_status._jlsgsr_upgrade ??= {};
								_status._jlsgsr_upgrade[player.playerid] ??= {};
								_status._jlsgsr_upgrade[player.playerid][name] = info;
							},
							player,
							name,
							info
						);
					}
				}
				//原srlose部分
				if (!game.getExtensionConfig("极略", "srlose") || _status._jlsgsr_upgrade?.[player.playerid]?.[name]?.[3]) {
					continue;
				}
				const skills = createList(name);
				if (skills.length < 2) {
					continue;
				}
				let str = "";
				for (const skill of skills) {
					str += '<div class="text" style="width:90%;display:inline-block">' + '<div class="skill"><font color="#FFFF00"><span style="font-size:18px">' + lib.translate[skill] + "</font></span></div>" + '<div><font color="#9AFF02"><span style="font-size:16px">' + get.skillInfoTranslation(skill, player) + "</font></span></div>" + "</div><br><br><br>";
				}
				const result = await player
					.chooseControl(skills)
					.set("prompt", "选择" + get.translation(name) + "禁用1个技能<br><br>" + str)
					.set("ai", () => get.event().choice)
					.set(
						"choice",
						(function () {
							return skills.randomGet();
						})()
					)
					.forResult();
				if (result.control == "cancel2") {
					continue;
				}
				player.removeSkill(result.control);
				player.update();
			}
		},
		//武将突破判断部分
		checkUpgrade(player, skill, createEvent = false) {
			if (!_status.gameStarted) {
				return null;
			}
			const upgradeList = game.getExtensionConfig("极略", "upgradeList")?.slice() || [];
			upgradeList.addArray(get.info("_jlsgsr_upgrade").originUpgradeList);
			const character = upgradeList.find(name => get.character(name)?.skills?.includes(skill));
			if (!character) {
				return null;
			}
			const upgradeStorage = _status._jlsgsr_upgrade?.[player.playerid] || {};
			if (!upgradeStorage[character]?.[2] && !upgradeStorage.other?.[skill]) {
				if (createEvent) {
					const next = game.createEvent("_jlsgsr_upgrade_extraUpgrade", false, get.event());
					next.set("player", player);
					next.set("skill", skill);
					next.setContent(get.info("_jlsgsr_upgrade").extraUpgrade);
					return next;
				}
				return false;
			}
			return true;
		},
		//武将突破技能显示列表
		createList(name) {
			const list = [];
			const info = get.character(name);
			if (info) {
				const skills = info.skills;
				for (const skill of skills) {
					let infox = get.info(skill);
					if (lib.translate[skill + "_info"] && infox.srlose) {
						list.add(skill);
					}
				}
			}
			return list;
		},
		//属性突破列表
		upgradeContent: {
			jlsgsr_diaochan: {
				"初始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"体力上限+1": async function (event, player, type) {
					const { addMaxHp } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addMaxHp(event, player, { type, num: 1 });
				},
			},
			jlsgsr_machao: {
				"出【杀】次数+2": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "sha", num: 2 });
				},
				"体力上限+1": async function (event, player, type) {
					const { addMaxHp } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addMaxHp(event, player, { type, num: 1 });
				},
			},
			jlsgsr_huaxiong: {
				"初始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
			},
			jlsgsr_xuzhu: {
				"初始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"体力上限+1": async function (event, player, type) {
					const { addMaxHp } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addMaxHp(event, player, { type, num: 1 });
				},
			},
			jlsgsr_xiaoqiao: {
				"初始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
			},
			jlsgsr_sunshangxiang: {
				"手牌上限+3": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "maxHandcard", num: 3 });
				},
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
			},
			jlsgsr_guanyu: {
				"出【杀】次数+2": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "sha", num: 2 });
				},
				"手牌上限+3": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "maxHandcard", num: 3 });
				},
			},
			jlsgsr_xiahoudun: {
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
				"手牌上限+3": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "maxHandcard", num: 3 });
				},
			},
			jlsgsr_ganning: {
				"起始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"出【杀】次数+2": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "sha", num: 2 });
				},
			},
			jlsgsr_simayi: {
				"初始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"体力上限+1": async function (event, player, type) {
					const { addMaxHp } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addMaxHp(event, player, { type, num: 1 });
				},
			},
			jlsgsr_zhugeliang: {
				"手牌上限+3": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "maxHandcard", num: 3 });
				},
				"体力上限+1": async function (event, player, type) {
					const { addMaxHp } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addMaxHp(event, player, { type, num: 1 });
				},
			},
			jlsgsr_caocao: {
				"手牌上限+3": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "maxHandcard", num: 3 });
				},
				"体力上限+1": async function (event, player, type) {
					const { addMaxHp } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addMaxHp(event, player, { type, num: 1 });
				},
			},
			jlsgsr_liubei: {
				"起始手牌数+3": async function (event, player, type) {
					const { addGamgDrawNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addGamgDrawNum(event, player, { type, num: 3 });
				},
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
			},
			jlsgsr_sunquan: {
				"出【杀】次数+2": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "sha", num: 2 });
				},
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
			},
			jlsgsr_lvbu: {
				"出【杀】次数+2": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "sha", num: 2 });
				},
				"摸牌数+1": async function (event, player, type) {
					const { addAttributeNum } = get.info("_jlsgsr_upgrade").upgradeTemplate;
					await addAttributeNum(event, player, { type, attribute: "draw", num: 1 });
				},
			},
		},
		//属性突破模板
		upgradeTemplate: {
			//增加某个属性数值
			async addAttributeNum(event, player, info) {
				game.addGlobalSkill("_jlsgsr_upgrade_effect", player);
				event.info[info.type] = `${info.attribute}|${info.num}`;
			},
			//增加初始手牌数
			async addGamgDrawNum(event, player, info) {
				player.when({ global: "gameDrawBegin" }).then(async (event, trigger, player) => {
					const me = player,
						numx = trigger.num;
					trigger.num =
						typeof numx == "function"
							? function (player) {
									if (player == me) {
										return numx(player) + info.num;
									}
									return numx(player);
								}
							: function (player) {
									if (player == me) {
										return numx + info.num;
									}
									return numx;
								};
				});
				event.info[info.type] = true;
			},
			//增加体力和体力上限
			async addMaxHp(event, player, info) {
				game.broadcastAll(
					function (player, num) {
						player.maxHp += num;
						player.hp += num;
						player.update();
					},
					player,
					info.num
				);
				event.info[info.type] = true;
			},
		},
		//非初始技能的突破事件
		async extraUpgrade(event, trigger, player) {
			const { skill } = event,
				upgradeStorage = _status._jlsgsr_upgrade?.[player.playerid] || {};
			upgradeStorage.other ??= {};
			if (upgradeStorage.other[skill]) {
				return;
			}
			const { createList } = get.info("_jlsgsr_upgrade");
			let name = Object.keys(upgradeStorage).find(name => {
				return createList(name).includes(skill);
			});
			if (name) {
				if (upgradeStorage?.[name]?.[2]) {
					event.check = true;
				}
			}
			if (!event.check) {
				const buttons = [skill, skill + "_faq"].map((v, i) => [v, `<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【${i === 1 ? "突破" : "原始"}】</div><div>${get.skillInfoTranslation(v)}</div></div>`]);
				let result = await player
					.chooseBool()
					.set("createDialog", [`是否突破【${get.translation(skill)}】`, [buttons, "textbutton"]])
					.set("ai", () => true)
					.forResult();
				event.check = result?.bool;
			}
			if (event.check) {
				upgradeStorage.other[skill] = true;
			} else {
				upgradeStorage.other[skill] = false;
			}
			game.broadcastAll(
				function (player, info) {
					_status._jlsgsr_upgrade ??= {};
					_status._jlsgsr_upgrade[player.playerid] = info;
				},
				player,
				upgradeStorage
			);
		},
	},
	_jlsgsr_upgrade_effect: {
		charlotte: true,
		ruleSkill: true,
		unique: true,
		mod: {
			maxHandcard(player, num) {
				let nameList = get.nameList(player),
					upgrade = _status._jlsgsr_upgrade?.[player.playerid] || {},
					numx = 0;
				for (let name in upgrade) {
					if (!nameList.includes(name)) {
						continue;
					}
					let infoList = upgrade[name].filter(info => typeof info === "string" && info.startsWith("maxHandcard")).map(info => Number(info.split("|")[1]));
					numx += infoList.reduce((sum, info) => sum + info, 0);
				}
				return num + numx;
			},
			cardUsable(card, player, num) {
				let nameList = get.nameList(player),
					upgrade = _status._jlsgsr_upgrade?.[player.playerid] || {},
					numx = 0;
				for (let name in upgrade) {
					if (!nameList.includes(name)) {
						continue;
					}
					let infoList = upgrade[name].filter(info => typeof info === "string" && info.startsWith("sha")).map(info => Number(info.split("|")[1]));
					numx += infoList.reduce((sum, info) => sum + info, 0);
				}
				if (get.name(card) == "sha") {
					return num + numx;
				}
			},
		},
		trigger: { player: "phaseDrawBegin2" },
		filter(event, player) {
			if (event.numFixed) {
				return false;
			}
			let nameList = get.nameList(player),
				upgrade = _status._jlsgsr_upgrade?.[player.playerid] || {};
			return nameList.some(name => {
				if (!(name in upgrade)) {
					return false;
				}
				return upgrade[name].some(info => typeof info === "string" && info.startsWith("draw"));
			});
		},
		forced: true,
		popup: false,
		async content(event, trigger, player) {
			let nameList = get.nameList(player),
				upgrade = _status._jlsgsr_upgrade?.[player.playerid] || {},
				num = 0;
			for (let name in upgrade) {
				if (!nameList.includes(name)) {
					continue;
				}
				let infoList = upgrade[name].filter(info => typeof info === "string" && info.startsWith("draw")).map(info => Number(info.split("|")[1]));
				num += infoList.reduce((sum, info) => sum + info, 0);
			}
			trigger.num += num;
		},
	},

	jlsg_wuwei: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "phaseDrawBegin1" },
		filter(event, player) {
			return event.num > 0 && !event.numFixed;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return event.num <= 3 && jlsgAi.aiShouldTrigger(player, jlsgAi.aiSupportScore(player, player, "draw", 3), 0, { threshold: 0.5 });
		},
		async content(event, trigger, player) {
			trigger.changeToZero();
			const cards = get.cards(3);
			await game.cardsGotoOrdering(cards);
			await player.showCards(cards);
			if (!cards.some(card => get.type(card) === "basic")) {
				await player.gain(cards, "gain2");
				return;
			}
			const sha = get.autoViewAs({ name: "sha" }, []);
			if (player.hasUseTarget(sha, false)) {
				while (cards.some(card => get.type(card) == "basic")) {
					const chooseCard = await player
						.chooseCardButton("无畏：请选择视为使用【杀】弃置的牌", cards)
						.set("filterButton", function (button) {
							return get.type(button.link) == "basic";
						})
						.set("ai", function (button) {
							return lib.jlsg.ai.aiSpendCardScore(button.link, get.player());
						})
						.forResult();
					if (!chooseCard.bool || !chooseCard.links?.length) {
						break;
					}
					const result = await player
						.chooseUseTarget("请选择无畏的目标", sha, "nodistance")
						.set("filterTarget", (card, player, target) => {
							if (!player.canUse(card, target, false)) {
								return false;
							}
							const targets = player
								.getHistory("useCard", evt => {
									const evtx = evt.getParent("jlsg_wuwei", true);
									if (evtx?.getParent("phaseDraw", true) != trigger) {
										return false;
									}
									return evt.targets?.length;
								})
								.reduce((list, evt) => list.addArray(evt.targets), []);
							return !targets.includes(target);
						})
						.set("ai", target => {
							const player = get.player(),
								jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
						})
						.forResult();
					if (!result?.bool) {
						break;
					} else {
						await game.cardsDiscard(chooseCard.links);
						cards.removeArray(chooseCard.links);
					}
				}
			}
			if (cards.length) {
				await player.gain(cards, "gain2");
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	jlsg_yansha: {
		audio: "ext:极略/audio/skill:2",
		logAudio(event, player) {
			return [`ext:极略/audio/skill/jlsg_yansha${event.name == "phaseDraw" ? "1" : "2"}.mp3`];
		},
		srlose: true,
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		onremove(player, skill) {
			const cards = player.getExpansions(skill);
			if (cards.length) {
				player.loseToDiscardpile(cards);
			}
		},
		trigger: { player: "phaseDrawBegin2" },
		filter(event) {
			return event.num > 0 && !event.numFixed;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (Math.min(3, player.hp) < player.countCards("h") && player.skipList.includes("phaseUse") && !player.skipList.includes("phaseDiscard")) {
				return true;
			}
			if (3 - player.getExpansions("jlsg_yansha").length <= 0 || player.countCards("h") <= 1) {
				return false;
			}
			return jlsgAi.aiShouldTrigger(player, jlsgAi.aiSupportScore(player, player, "draw", 2), 2, { threshold: 0.5 });
		},
		async content(event, trigger, player) {
			trigger.num--;
			const phase = trigger.getParent("phase");
			player.when({ player: "phaseDiscardBegin" }).then(async (event, trigger, player) => {
				if (phase != trigger.getParent("phase")) {
					return;
				}
				const result = await player
					.chooseCard(`###${get.prompt("jlsg_yansha")}###将一张手牌牌置于武将牌上作为「掩」`, "h")
					.set("ai", card => lib.jlsg.ai.aiSpendCardScore(card, get.player()))
					.forResult();
				if (result.bool && result.cards.length) {
					player.logSkill("jlsg_yansha");
					const next = player.addToExpansion(result.cards, player, "give");
					next.gaintag.add("jlsg_yansha");
					await next;
				}
			});
		},
		group: ["jlsg_yansha_sha"],
		subSkill: {
			sha: {
				audio: "jlsg_yansha",
				trigger: { global: "shaBegin" },
				filter(event, player) {
					return event.player != player && player.countExpansions("jlsg_yansha") > 0 && event.player.countCards("he") > 0;
				},
				logTarget: "player",
				prompt(event, player) {
					return get.prompt("jlsg_yansha", event.player);
				},
				prompt2: "一名其他角色使用【杀】选择目标后，你可以将一张「掩」置入弃牌堆，然后获得其两张牌。",
				/** 掩杀取牌收益：结合来源牌值、被杀者安危与装备解锁 */
				aiGrabScore(event, player) {
					const jlsgAi = lib.jlsg.ai,
						source = event.player,
						victim = event.target;
					if (!source?.isIn() || !source.countCards("he") || !player.countExpansions("jlsg_yansha")) {
						return 0;
					}
					const cards = source.getCards("he"),
						cardValue = (jlsgAi.aiCardsValue(cards, player) / Math.max(1, cards.length)) * 2;
					let score = 0;
					if (jlsgAi.aiAttitude(player, source) < 0) {
						score += cardValue + jlsgAi.aiTargetScore(player, source, "disrupt") * 0.3;
						const subtypes = ["equip1", "equip2", "equip3", "equip4", "equip5"];
						for (const subtype of subtypes) {
							if (!player.getEquips(subtype).length && source.getEquips(subtype).length) {
								score += 2;
							}
						}
					} else if (jlsgAi.aiAttitude(player, victim) > 0) {
						if (victim.isDamaged() && victim.getEquip("baiyin")) {
							score += 2;
						}
						if (!victim.countCards("h")) {
							score += 1;
						}
					}
					return score - (jlsgAi.aiNeedDefend(player) ? 0.5 : 0);
				},
				check(event, player) {
					return get.info("jlsg_yansha_sha").aiGrabScore(event, player) > 0;
				},
				async content(event, trigger, player) {
					const result = await player.chooseCardButton("掩杀", player.getExpansions("jlsg_yansha"), true).forResult();
					if (result.bool && result.links?.length) {
						await player.loseToDiscardpile(result.links);
						if (trigger.player.countCards("he")) {
							await player.gainPlayerCard(trigger.player, 2, "he", true);
						}
					}
				},
			},
		},
	},
	jlsg_liuyun: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: "phaseUse",
		usable: 1,
		filterCard(card) {
			return get.color(card) == "black";
		},
		position: "he",
		filter(event, player) {
			return player.countDiscardableCards(player, "he", card => get.color(card) == "black") > 0 && !player.isLinked();
		},
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		prompt: "横置并弃置一张黑色牌，令一名角色选择一项：回复一点体力或摸两张牌",
		filterTarget: true,
		async content(event, trigger, player) {
			await player.link();
			const target = event.targets[0];
			if (target.isHealthy()) {
				await target.draw(2);
			} else {
				const result = await target
					.chooseControl("draw_card", "recover_hp")
					.set("ai", function () {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai;
						const recover = jlsgAi.aiSupportScore(player, player, "recover") + (player.hp <= 2 && player.maxHp > 2 ? 2 : 0);
						const draw = jlsgAi.aiSupportScore(player, player, "draw", 2);
						return recover > draw ? "recover_hp" : "draw_card";
					})
					.forResult();
				switch (result.control) {
					case "recover_hp":
						await target.recover(1);
						break;
					case "draw_card":
						await target.draw(2);
						break;
				}
			}
		},
		ai: {
			threaten: 1.5,
			expose: 0.2,
			order: 9,
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai;
					let score = jlsgAi.aiAidScore(player, player, "recover") + jlsgAi.aiSupportScore(player, player, "draw", 2) * 0.5;
					if (player.countCards("h") > player.hp) {
						score += 1;
					}
					if (jlsgAi.aiNeedDefend(player)) {
						score -= 1.5;
					}
					return score;
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiTargetScore(player, target, "support") / 3 + jlsgAi.aiAidScore(player, target, "recover") * 0.5;
				},
			},
		},
	},
	jlsg_lingbo: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { global: "phaseZhunbeiBegin" },
		filter(event, player) {
			if (!player.isLinked()) {
				return false;
			}
			return game.hasPlayer(current => {
				return current.countCards("je");
			});
		},
		/** 凌波置顶目标评分：优先移除敌方判定/关键装备，或帮友方解除判定 */
		aiMoveScore(target) {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai,
				att = jlsgAi.aiAttitude(player, target);
			let score = target.getCards("j").length * 2;
			score += jlsgAi.aiCardsValue(target.getCards("e"), player) * (att < 0 ? 0.25 : 0.05);
			if (att > 0) {
				score += target.getCards("j").length * 1.5;
			}
			return score;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget("###是否发动【凌波】？###将场上的一张牌置于牌堆顶", function (card, player, target) {
					return target.countCards("ej") > 0;
				})
				.set("ai", target => get.info("jlsg_lingbo").aiMoveScore(target))
				.forResult();
		},
		async content(event, trigger, player) {
			await player.link();
			const {
				targets: [target],
			} = event;
			const result = await player.choosePlayerCard("将目标的一张牌置于牌堆顶", target, "ej", true).forResult();
			if (!result.bool || !result.links?.length) {
				return;
			}
			const {
				links: [card],
			} = result;
			await target.lose(card, ui.cardPile, "insert", "visible");
			target.$throw(card, 1000);
			game.log(player, "将", card, "置于牌堆顶");
			if (target == game.me) {
				await game.delay(0.5);
			}
		},
		ai: {
			effect: {
				target(card) {
					if (card.name == "tiesuo") {
						return 0.5;
					}
				},
			},
		},
	},
	jlsg_qingcheng: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: ["chooseToUse", "chooseToRespond"],
		filter(event, player) {
			if (player.isLinked()) {
				return event.filterCard(get.autoViewAs({ name: "shan" }, []), player, event);
			}
			return event.filterCard(get.autoViewAs({ name: "sha" }, []), player, event);
		},
		filterCard() {
			return false;
		},
		selectCard: -1,
		viewAs(cards, player) {
			if (player.isLinked()) {
				return { name: "shan" };
			}
			return { name: "sha" };
		},
		prompt: "横置武将牌，视为使用/打出一张杀<br>重置武将牌，视为使用/打出一张闪",
		check: () => 1,
		async precontent(event, trigger, player) {
			await player.link();
		},
		ai: {
			respondSha: true,
			respondShan: true,
			skillTagFilter(player, tag) {
				let filter;
				switch (tag) {
					case "respondSha":
						filter = !player.isLinked();
						break;
					case "respondShan":
						filter = player.isLinked();
						break;
				}
				return filter;
			},
		},
	},
	jlsg_aozhan: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mod: {
			cardUsable(card, player, num) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_aozhan"))) {
					return Infinity;
				}
			},
			ignoredHandcard(card, player) {
				if (card.hasGaintag("jlsg_aozhan")) {
					return true;
				}
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && card.hasGaintag("jlsg_aozhan")) {
					return false;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			source: "damageSource",
			global: "damageEnd",
		},
		filter(event, player, name) {
			if (event.num <= 0) {
				return false;
			}
			if (name == "damageEnd" && event.player != player) {
				const { checkUpgrade } = get.info("_jlsgsr_upgrade");
				return checkUpgrade(player, "jlsg_aozhan");
			}
			return true;
		},
		frequent: "check",
		check() {
			return true;
		},
		content: [
			async (event, trigger, player) => {
				return player.draw({ num: 1 }).forResult();
			},
			async (event, trigger, player, result) => {
				const { cards } = result || {};
				if (cards?.length) {
					const cardsx = cards.filter(card => get.is.damageCard(card));
					if (cardsx.length) {
						player.addGaintag(cardsx, event.name);
					}
				}
			},
		],
	},
	jlsg_huxiao: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "damageBegin1",
		},
		filter(event, player) {
			if (!event.source) {
				return false;
			}
			return ["sha", "juedou"].includes(event.card?.name) && player.hasDiscardableCards(player, "he", card => get.is.damageCard(card));
		},
		async cost(event, trigger, player) {
			let translation = get.skillInfoTranslation(event.skill, player);
			let index = translation.indexOf("1");
			event.result = await player
				.chooseToDiscard({
					prompt: `${get.translation(event.skill)}：是否弃置一张伤害牌，令${get.translation(trigger.source)}对${get.translation(trigger.player)}造成的伤害+1？`,
					prompt2: translation.slice(index + 2),
					selectCard: [1, 1],
					filterCard: card => get.is.damageCard(card),
					ai(card) {
						const evt = get.event();
						if (!evt.discardCheck) {
							return 0;
						}
						return lib.jlsg.ai.aiSpendCardScore(card, get.player()) + evt.discardCheck;
					},
					discardCheck: lib.jlsg.ai.aiDamageScore(player, trigger.player, 1, trigger.nature) > 0 ? 2 : 0,
					chooseonly: true,
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard({ cards: event.cards });
			trigger.num++;
			game.log(player, `令伤害`, `#y+1`);
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			const result = await player
				.chooseBool({
					prompt: `${get.translation(event.name)}：是否翻${upgrade ? "" : "至背"}面，令此伤害再+1？`,
					prompt2: `然后若你背面朝上，你摸两张牌`,
					ai(event, player) {
						const trigger = event.getTrigger(),
							target = trigger?.player,
							gain = target ? lib.jlsg.ai.aiDamageScore(player, target) : 1;
						// 背面朝上可摸二，正面翻背面则推迟回合，需结合血线权衡
						return gain > (player.isTurnedOver() ? 0.5 : lib.jlsg.ai.aiNeedDefend(player) ? 3 : 1.5);
					},
				})
				.forResult();
			if (result?.bool) {
				if (upgrade) {
					await player.turnOver();
				} else {
					await player.turnOver(true);
				}
				trigger.num++;
				game.log(player, `令伤害`, `#y+1`);
				if (player.isTurnedOver()) {
					await player.draw({ num: 2 });
				}
			}
		},
	},
	jlsg_guicai: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		trigger: { global: "judge" },
		/** 鬼才改判牌评分：改判收益扣除打出手牌的防守代价 */
		aiCardScore(card) {
			const trigger = get.event().getTrigger(),
				{ player, judging } = get.event(),
				attitude = lib.jlsg.ai.aiAttitude(player, trigger.player),
				result = trigger.judge(card) - trigger.judge(judging);
			if (!attitude) {
				return 0;
			}
			const gain = attitude > 0 ? result : -result;
			return gain - get.value(card, player) / 5;
		},
		check(event, player) {
			const judge = event.judge(event.player.judging[0]),
				att = lib.jlsg.ai.aiAttitude(player, event.player);
			if (att > 0) {
				return judge <= 0;
			}
			if (att < 0) {
				return judge >= 0;
			}
			return event.player === player && judge <= 0;
		},
		async content(event, trigger, player) {
			let str = `${get.translation(trigger.player)}的${trigger.judgestr || ""}判定为
						${get.translation(trigger.player.judging[0])}，打出一张牌代替之或亮出牌顶的一张牌代替之`;
			const result = await player
				.chooseCard(str, "he")
				.set("filterCard", (card, player, event) => {
					const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
					if (mod2 != "unchanged") {
						return mod2;
					}
					const mod = game.checkMod(card, player, "unchanged", "cardRespondable", player);
					if (mod != "unchanged") {
						return mod;
					}
					return true;
				})
				.set("ai", function (card) {
					return get.info("jlsg_guicai").aiCardScore(card);
				})
				.set("judging", trigger.player.judging[0])
				.forResult();
			if (result.bool && result.cards?.length) {
				event.cards = result.cards;
			} else {
				event.cards = get.cards(1);
				game.log(player, "亮出了牌堆顶的", event.cards);
				await player.showCards(event.cards);
			}
			const next = player.respond(event.cards, event.name, "highlight", "noOrdering");
			await next;
			const { cards } = next;
			if (cards?.length) {
				if (trigger.player.judging[0].clone) {
					trigger.player.judging[0].clone.classList.remove("thrownhighlight");
					game.broadcast(function (card) {
						if (card.clone) {
							card.clone.classList.remove("thrownhighlight");
						}
					}, trigger.player.judging[0]);
					game.addVideo("deletenode", player, get.cardsInfo([trigger.player.judging[0].clone]));
				}
				await game.cardsDiscard(trigger.player.judging[0]);
				trigger.player.judging[0] = cards[0];
				trigger.orderingCards.addArray(cards);
				game.log(trigger.player, "的判定牌改为", cards);
				await game.delay(2);
				const { checkUpgrade } = get.info("_jlsgsr_upgrade");
				const upgrade = checkUpgrade(player, event.name);
				await player.draw(upgrade ? 2 : 1);
			}
		},
		ai: {
			tag: {
				rejudge: 1,
			},
		},
	},
	jlsg_langgu: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		trigger: { global: "damageBegin1" },
		filter(event, player) {
			const target = get.info("jlsg_langgu").logTarget(event, player);
			return target?.isIn() && target != player;
		},
		check(event, player) {
			return true;
		},
		logTarget(event, player) {
			if (event.player == player) {
				return event.source;
			} else if (event.source == player) {
				return event.player;
			}
			return null;
		},
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (upgrade) {
				await player.draw();
			}
			await player
				.judge(event.name, card => {
					const event = get.event().getParent("jlsg_langgu"),
						suit = get.suit(card);
					const trigger = event.getTrigger(),
						player = event.player;
					const { source, player: target } = trigger;
					if (suit == "heart") {
						return -get.damageEffect(target, source, player, trigger.nature);
					} else if (suit == "diamond") {
						return get.effect(player, { name: "draw" }, player, player);
					} else if (suit == "spade") {
						return get.damageEffect(target, source, player, trigger.nature);
					} else if (suit == "club") {
						if (source.countDiscardableCards(player, "he")) {
							return get.effect(source, { name: "guohe_copy2" }, player, player);
						}
					}
					return 0;
				})
				.set("judge2", () => true)
				.set("source", trigger.source)
				.set("target", trigger.player)
				.set("callback", async function (event, _, player) {
					const { judgeResult: result } = event,
						trigger = event.getParent(2).getTrigger();
					const target = get.info("jlsg_langgu").logTarget(trigger, player);
					switch (result?.suit) {
						case "spade":
							trigger.num++;
							break;
						case "heart":
							trigger.num--;
							break;
						case "club":
							if (target.countDiscardableCards(player, "he")) {
								await player.discardPlayerCard(target, true, "he");
							}
							break;
						case "diamond":
							await player.draw(1);
							break;
					}
				});
		},
		ai: {
			expose: 0.2,
			maixie_defend: true,
			effect: {
				target(card, player, target) {
					if (!get.tag(card, "damage") || player.hasSkillTag("jueqing", false, target)) {
						return;
					} else if (!target.hasFriend()) {
						return;
					}
					return [0.8, 0.5, 0.8, -0.5];
				},
				player(card, player, target) {
					if (!get.tag(card, "damage") || player.hasSkillTag("jueqing", false, target)) {
						return;
					} else if (!player.hasFriend()) {
						return;
					}
					return [0.8, 0.5, 0.8, -0.5];
				},
			},
		},
	},
	jlsg_zhuizun: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		limited: true,
		xiandingji: true,
		skillAnimation: true,
		animationStr: "追尊",
		animationColor: "water",
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mark: true,
		intro: {
			content: "limited",
		},
		enable: "chooseToUse",
		filter(event, player) {
			if (event.type != "dying") {
				return false;
			} else if (player != event.dying) {
				return false;
			} else if (player.storage.jlsg_zhuizun) {
				return false;
			}
			return true;
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			await player.recoverTo(upgrade ? player.maxHp : 1);
			const result = await player.judge(event.name).forResult();
			if (!result || !result?.suit) {
				return;
			}
			const suit = result.suit,
				targets = game.filterPlayer(current => current != player).sortBySeat(_status.currentPhase),
				cards = [],
				otherCards = [],
				lose_list = [];
			player.line(targets);
			for (let target of targets) {
				let hs = target.getGainableCards(player, "h", card => get.suit(card) == suit);
				if (hs.length) {
					lose_list.push([target, hs]);
					cards.addArray(hs);
				}
			}
			if (upgrade) {
				let discardPile = _status.discarded.filter(card => get.suit(card) == suit && get.position(card) == "d");
				if (discardPile.length) {
					cards.addArray(discardPile);
					otherCards.addArray(discardPile);
				}
			}
			if (cards.length) {
				await game
					.loseAsync({
						player,
						cards,
						lose_list,
						otherCards,
						animate: "giveAuto",
					})
					.setContent(lib.jlsg.gaincardToOne);
			}
			player.insertPhase("jlsg_zhuizun");
		},
		ai: {
			order: 1,
			threaten(player, target) {
				if (!target.storage.jlsg_zhuizun) {
					return 0.6;
				}
			},
			save: true,
			skillTagFilter(player) {
				if (player.storage.jlsg_zhuizun) {
					return false;
				}
				if (player.hp > 0) {
					return false;
				}
			},
			result: {
				player: 10,
			},
		},
	},
	jlsg_tianshang: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "die" },
		forceDie: true,
		limited: true,
		skillAnimation: true,
		animationColor: "thunder",
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget("是否发动【天殇】？", function (card, player, target) {
					return player != target;
				})
				.set("ai", function (target) {
					const player = get.player(),
						jlsgAi = lib.jlsg.ai;
					if (jlsgAi.aiAttitude(player, target) <= 0) {
						return 0;
					}
					return 1 + jlsgAi.aiAidScore(player, target, "recover") + jlsgAi.aiSupportScore(player, target, "draw", 1) + (target.hasSkillTag("maixie_hp") ? 2 : 0);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const {
					targets: [target],
				} = event,
				skills = ["jlsg_huiqu", "jlsg_yiji"].filter(s => player.hasSkill(s));
			await target.addSkills(skills);
			await target.gainMaxHp(1);
			await target.recover(1);
		},
		ai: {
			expose: 0.5,
		},
	},
	jlsg_yiji: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		inherit: "yiji",
	},
	jlsg_huiqu: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.countDiscardableCards(player, "h");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard("是否弃置一张手牌发动【慧觑】？")
				.set("ai", function (card) {
					return lib.jlsg.ai.aiSpendCardScore(card, get.player()) + (get.event().check ? 2 : 0);
				})
				.set("check", player.canMoveCard(true))
				.set("chooseonly", true)
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			const judge = await player
				.judge(card => {
					if (get.color(card) == "red") {
						if (get.player().canMoveCard(true)) {
							return 2;
						}
						return 0;
					}
					return 2;
				})
				.forResult();
			if (judge.bool) {
				if (judge.color == "red") {
					await player.moveCard();
				} else {
					const result = await player
						.chooseTarget("选择一名目标对其造成1点伤害，然后摸一张牌。", true)
						.set("ai", function (target) {
							const player = get.player(),
								jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
						})
						.forResult();
					if (result.bool && result.targets?.length) {
						const {
							targets: [target],
						} = result;
						player.line(target);
						await target.damage(1, player);
						await player.draw(1);
					}
				}
			}
		},
	},
	jlsg_jiwu: {
		audio: "ext:极略/audio/skill:2",
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mod: {
			attackRangeBase(player) {
				let num = lib.card?.fangtian?.distance?.attackFrom;
				if (typeof num != "number" || !player.hasEmptySlot(1)) {
					return;
				}
				return Math.max(player.getEquipRange(player.getCards("e")), 1 - num);
			},
			selectTarget(card, player, range) {
				if (!player.hasEmptySlot(1) || !lib.card.fangtian || player.hasSkillTag("unequip_equip1")) {
					return;
				}
				get.info("fangtian_skill").mod.selectTarget.apply(this, arguments);
			},
		},
		trigger: {
			player: ["useCard1", "loseAfter"],
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			if (event.name == "useCard") {
				return event.card.name == "sha";
			}
			if (player.countCards("h")) {
				return false;
			}
			if (event.type != "use" && event.getParent()?.name != "useCard") {
				return false;
			}
			return event.getParent("useCard")?.player == player && event.getl(player)?.hs?.length > 0;
		},
		forced: true,
		popup: false,
		async content(event, trigger, player) {
			if (trigger.name == "useCard") {
				player.logSkill(event.name);
				const { checkUpgrade } = get.info("_jlsgsr_upgrade");
				const upgrade = checkUpgrade(player, event.name);
				if (trigger.jlsg_jiwu || (upgrade && player.getHistory("useCard").indexOf(trigger) == 0)) {
					game.log(trigger.card, "不可响应");
					trigger.directHit.addArray(game.players);
					if (upgrade) {
						trigger.baseDamage++;
					}
				}
				if (player.hasEmptySlot(1) && lib.card.fangtian && !player.hasSkillTag("unequip_equip1")) {
					trigger.baseDamage++;
				}
			} else {
				let evt = trigger.getParent("useCard");
				if (evt.player == player) {
					evt.jlsg_jiwu = true;
				}
			}
		},
	},
	jlsg_sheji: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		enable: "chooseToUse",
		filter(event, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_sheji"),
				hs = player.getCards("h"),
				equip1 = player.getCards("e", card => get.subtype(card) == "equip1");
			if (upgrade && hs.length) {
				let allEnabled = true;
				for (let card of hs) {
					if (game.checkMod(card, player, "unchanged", "cardEnabled2", player) === false) {
						allEnabled = false;
						break;
					}
				}
				// 有手牌被禁用时仅否决“所有手牌”分支，仍可继续判定装备区武器
				if (allEnabled && event.filterCard(get.autoViewAs({ name: "sha", cards: hs, isCard: false }, hs), player, event)) {
					return true;
				}
			}
			if (!equip1.length) {
				return false;
			}
			return equip1.some(card => event.filterCard(get.autoViewAs({ name: "sha", cards: [card], isCard: false }, [card]), player, event));
		},
		viewAs: {
			name: "sha",
		},
		prompt(event) {
			const player = event.player;
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_sheji");
			return `将一张装备区内的武器牌${upgrade ? "或所有手牌" : ""}当作【杀】使用`;
		},
		position: "he",
		selectCard() {
			const player = get.player();
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_sheji");
			if (upgrade) {
				// 无手牌时仍可选装备区武器，上限不能低于下限 1
				return [1, Math.max(1, player.countCards("h"))];
			}
			return [1, 1];
		},
		filterCard(card, player) {
			if (get.position(card) == "e") {
				return get.subtype(card) == "equip1";
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_sheji");
			return upgrade && get.position(card) == "h";
		},
		check(card) {
			if (get.position(card) == "e") {
				return 114514;
			}
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		allowChooseAll: true,
		filterOk() {
			if (ui.selected.cards.length == 1 && get.position(ui.selected.cards[0]) == "e") {
				return true;
			}
			const player = get.player();
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_sheji");
			return upgrade && ui.selected.cards.every(card => get.position(card) == "h") && ui.selected.cards.length == player.countCards("h");
		},
		group: "jlsg_sheji_buff",
		subSkill: {
			buff: {
				audio: "jlsg_sheji",
				trigger: { global: "damageSource" },
				filter(event, player) {
					if (event.num <= 0) {
						return false;
					}
					if (!event.source?.isIn()) {
						return false;
					}
					return event.source.countEnabledSlot("equip1") > 0;
				},
				async cost(event, trigger, player) {
					const str = trigger.source.getEquips("equip1").length ? "获得其区域内的武器牌" : "将一张临时武器牌置入其装备区",
						equip1 = trigger.source.getGainableCards(player, "e", card => get.subtype(card) == "equip1");
					const result = await player
						.chooseBool(`###${get.prompt(event.skill, trigger.source)}###${str}`)
						.set("ai", (event, player) => {
							const equip1 = get.event().equip1,
								target = event.getTrigger().source,
								jlsgAi = lib.jlsg.ai;
							if (equip1.length) {
								return jlsgAi.aiAttitude(player, target) < 0 && jlsgAi.aiCardWeight(equip1[0], target, player) > 2;
							}
							return jlsgAi.aiAttitude(player, target) > 0 && !target.getEquips("equip1").length;
						})
						.set("equip1", equip1)
						.forResult();
					event.result = {
						bool: result?.bool,
						targets: [trigger.source],
					};
				},
				async content(event, trigger, player) {
					const [target] = event.targets;
					if (target.getEquips("equip1").length) {
						const equip1 = target.getGainableCards(player, "e", card => get.subtype(card) == "equip1");
						if (equip1.length) {
							await player.gain(equip1, target, "giveAuto");
						}
					} else {
						const { createTempCard, typePBTY } = lib.jlsg;
						const name = typePBTY["equip"].filter(i => get.subtype(i[2]) == "equip1").randomGet()?.[2];
						const card = createTempCard(name, null, null, null, true);
						if (card && target.canEquip(card)) {
							await target.equip(card, true);
						}
					}
				},
			},
		},
		ai: {
			order(item, player) {
				const jlsgAi = lib.jlsg.ai;
				return get.order({ name: "sha" }, player || get.player()) + (jlsgAi.aiScene(player || get.player()) === "defend" ? 6 : 1);
			},
			result: {
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return -(1 + Math.max(0, jlsgAi.aiOffenseScore(player, target, 1)) * 0.3 + (jlsgAi.aiLethal(target, 1) ? 2 : 0));
				},
			},
		},
	},
	jlsg_xingyi: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		srlose: true,
		filter(event, player) {
			return game.hasPlayer(current => {
				return current != player && current.countGainableCards(player, "h");
			});
		},
		filterTarget(card, player, target) {
			return target.countGainableCards(player, "h") && player != target;
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
			} = event;
			await player.gainPlayerCard(target, "h", true);
			await target.recover(1);
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support") + 1;
			},
			threaten: 2,
			result: {
				player(card, player) {
					return 1 + (lib.jlsg.ai.aiNeedDefend(player) ? 1 : 0);
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						att = jlsgAi.aiAttitude(player, target);
					const recover = jlsgAi.aiAidScore(player, target, "recover") * 2;
					const steal = jlsgAi.aiCardsValue(target.getGainableCards(player, "h"), player) * (att < 0 ? 0.4 : -0.25);
					return recover + steal + (att > 0 ? 0.5 : 0);
				},
			},
		},
	},
	jlsg_guagu: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { global: "dying" },
		filter(event, player) {
			return event.player.hp <= 0 && event.player.countDiscardableCards(player, "h");
		},
		logTarget: "player",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				dying = event.player,
				num = dying.countDiscardableCards(player, "h");
			if (jlsgAi.aiAttitude(player, dying) > 0 && dying.hasSkillTag("nosave")) {
				return false;
			}
			if (jlsgAi.aiLethal(dying, 1) && jlsgAi.aiAttitude(player, dying) > 0) {
				return true;
			}
			return jlsgAi.aiSaveScore(player, dying, event.source) + (num - 3) * (jlsgAi.aiAttitude(player, dying) > 0 ? 0.6 : -0.6) > 0;
		},
		async content(event, trigger, player) {
			const result = await player.discardPlayerCard(trigger.player, true, "h", trigger.player.countCards("h")).forResult();
			await trigger.player.recover(1);
			if (result.links?.length > 1) {
				await trigger.player.draw(1);
			}
		},
		ai: {
			expose: 0.2,
			threaten: 1.5,
		},
	},
	jlsg_wuqin: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "phaseJieshuBegin" },
		filter(event, player) {
			return player.countDiscardableCards(player, "h", card => get.type(card) == "basic");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard(get.prompt("jlsg_wuqin"), card => get.type(card) == "basic")
				.set("ai", card => lib.jlsg.ai.aiSpendCardScore(card, get.player()) - 2)
				.set("chooseonly", true)
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			await player.draw(2);
			const phase = trigger.getParent("phase", true);
			if (phase) {
				phase.phaseList.splice(phase.num + 1, 0, `phaseUse|${event.name}`);
			} else {
				await player.phaseUse();
			}
		},
	},
	jlsg_lijian: {
		audio: "ext:极略/audio/skill:2",
	},
	jlsg_shujian: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "jlsg_lijian",
		usable(skill, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, skill);
			return upgrade ? 2 : 1;
		},
		enable: "phaseUse",
		filter() {
			const card = get.autoViewAs({ name: "juedou", isCard: true, storage: { nowuxie: true } }, []);
			return game.hasPlayer(current => {
				return game.hasPlayer(currentx => {
					return current !== currentx && current.canUse(card, currentx, false, false);
				});
			});
		},
		selectTarget: [2, Infinity],
		filterTarget(card, player, target) {
			card ??= get.autoViewAs({ name: "juedou", isCard: true, storage: { nowuxie: true } }, []);
			if (!ui.selected.targets?.length) {
				return game.hasPlayer(current => target.canUse(card, current, false, false) && current.canUse(card, target, false, false));
			}
			const targets = ui.selected.targets.concat([target]).sortBySeat(player);
			for (const targetx of targets) {
				const targetsx = targets.slice().sortBySeat(targetx);
				if (!targetx.canUse(card, targetsx[1], false, false)) {
					return false;
				}
			}
			return true;
		},
		complexTarget: true,
		selectTargetAi(event, player) {
			const evt = event || get.event();
			const cache = evt?.getTempCache?.("jlsg_shujian", "targets");
			if (Array.isArray(cache)) {
				return cache;
			}
			const store = list => {
				evt?.putTempCache?.("jlsg_shujian", "targets", list);
				return list;
			};
			const candidates = game.filterPlayer().sortBySeat(player);
			const n = candidates.length;
			if (n < 2) {
				return store([]);
			}
			const vcard = get.autoViewAs({ name: "juedou", isCard: true, storage: { nowuxie: true } }, []);
			// 有向边：from 视为对 to 使用【决斗】时，站在 player 立场的综合收益。
			// get.effect 已合并“使用者收益×对使用者态度”与“目标损益×对目标态度”，
			// 并计入杀的数量、体力、手牌数等修正；不可用边记为 -Infinity。
			const edges = candidates.map((from, i) =>
				candidates.map((to, j) => {
					if (i === j || !from.canUse(vcard, to, false, false)) {
						return -Infinity;
					}
					const value = get.effect_use(to, vcard, from, player);
					return Number.isFinite(value) ? value : -Infinity;
				})
			);
			let best = [];
			let bestScore = -Infinity;
			const order = [];
			const used = new Array(n).fill(false);
			// 枚举“有向环”：人数多时只做两人环兜底，避免阶乘搜索
			if (n <= 10) {
				const search = sum => {
					const len = order.length;
					if (len >= 2) {
						const close = edges[order[len - 1]][order[0]];
						if (Number.isFinite(close)) {
							const total = sum + close;
							if (total > bestScore + 1e-9 || (Math.abs(total - bestScore) <= 1e-9 && len < best.length)) {
								bestScore = total;
								best = order.map(i => candidates[i]);
							}
						}
					}
					if (len === n) {
						return;
					}
					for (let i = 0; i < n; i++) {
						if (used[i]) {
							continue;
						}
						// 同一环旋转后边集相同，固定最小下标为起点，避免重复枚举
						if (len && i < order[0]) {
							continue;
						}
						const edge = len === 0 ? 0 : edges[order[len - 1]][i];
						if (len && !Number.isFinite(edge)) {
							continue;
						}
						used[i] = true;
						order.push(i);
						search(sum + edge);
						order.pop();
						used[i] = false;
					}
				};
				search(0);
			} else {
				for (let i = 0; i < n; i++) {
					for (let j = 0; j < n; j++) {
						if (i === j) {
							continue;
						}
						const score = edges[i][j] + edges[j][i];
						if (Number.isFinite(score) && score > bestScore) {
							bestScore = score;
							best = [candidates[i], candidates[j]];
						}
					}
				}
			}
			// 目标角色中包含玩家自己，则临时【杀】收益不计入技能发动收益
			const shaBonus = best.includes(player) ? 0 : 2;
			const threshold = lib.jlsg.ai.aiScene(player) === "defend" ? 2 : 0;
			if (!best.length || bestScore + shaBonus <= threshold) {
				return store([]);
			}
			return store(best);
		},
		multiline: true,
		async contentBefore(event, trigger, player) {
			const { createTempCard } = lib.jlsg;
			const sha = createTempCard("sha", null, null, null, true);
			if (sha) {
				await player.gain({ cards: [sha], animate: "gain2" });
			}
		},
		async content(event, trigger, player) {
			const { targets, target } = event;
			const targetx = targets.slice().sortBySeat(target)[1];
			const card = get.autoViewAs({ name: "juedou", isCard: true, storage: { nowuxie: true } }, []);
			if (target.canUse(card, targetx, false, false)) {
				await target.useCard({ card, cards: [], targets: [targetx], noai: target !== player });
			}
		},
		ai: {
			threaten: 3,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 4;
			},
			result: {
				player(player, target) {
					let targets = get.event().getTempCache("jlsg_shujian", "targets");
					if (!targets?.length) {
						targets = get.info("jlsg_shujian").selectTargetAi(get.event(), player);
					}
					//避免在全场未知的情况下发动
					if (!game.hasPlayer(current => current !== player && get.attitude(player, current) !== 0)) {
						return 0;
					}
					if (Array.isArray(targets)) {
						if (!target) {
							return targets.length >= 2 ? 1 : 0;
						}
						const index = targets.indexOf(target);
						if (index > -1) {
							return targets.length - index;
						}
					}
					return 0;
				},
				target(player, target) {
					// 分值必须放在 result.player：result.target 会被 attitude 再乘一次，
					// 敌人会翻转正负、中立角色会被乘成 0，无法精确控制集合与顺序。
					return 0;
				},
			},
		},
	},
	jlsg_manwu: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			target: "useCardToTarget",
		},
		filter(event, player) {
			return event.player !== player && ["sha", "juedou"].includes(event.card.name);
		},
		async cost(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.skill);
			let prompt2 = `令其随机将一张方片手牌置于其的判定区，视为【乐不思蜀】。`;
			if (upgrade) {
				prompt2 += "若其无法如此做，改为你随机获得其一张牌并令其失去1点体力。";
			}
			event.result = await player
				.chooseBool({
					prompt: get.prompt(event.skill, trigger.player),
					prompt2,
					ai(event, player) {
						const jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiShouldTrigger(player, get.info("jlsg_manwu").aiBranchScore(event, player), 0, { threshold: 0.3 });
					},
				})
				.forResult();
		},
		/** 慢雾分支评分：有方片且无乐时不浪费升级的夺牌失血分支 */
		aiBranchScore(event, player) {
			const jlsgAi = lib.jlsg.ai,
				target = event.getTrigger().player,
				{ checkUpgrade } = get.info("_jlsgsr_upgrade"),
				upgrade = checkUpgrade(player, "jlsg_manwu"),
				canLebu = target.hasCards("h", card => get.suit(card) === "diamond") && target.canAddJudge("lebu");
			if (!upgrade || (canLebu && !target.hasJudge("lebu"))) {
				return canLebu ? jlsgAi.aiSupportScore(player, target, "loseHp", 1) + jlsgAi.aiTargetScore(player, target, "disrupt") * 0.3 : 0;
			}
			return jlsgAi.aiCardsValue(target.getCards("he"), player) * 0.3 + jlsgAi.aiDamageScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 4 : 0);
		},
		logTarget: "player",
		async content(event, trigger, player) {
			const [target] = event.targets;
			const cards = target.getCards("h", card => get.suit(card) === "diamond");
			// 描述要求“随机”选择一张可置入判定区的方片手牌
			let card = cards.filter(card => target.canAddJudge(get.autoViewAs({ name: "lebu" }, [card]), target)).randomGet();
			if (card) {
				await target.addJudge(get.autoViewAs({ name: "lebu" }, [card]), [card]);
				return;
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (!upgrade) {
				return;
			}
			if (target.hasGainableCards(player, "he")) {
				await player.randomGain({ target });
				await target.loseHp(1);
			}
		},
		ai: {
			effect: {
				target_use(card, player, target) {
					if (player === target || !["sha", "juedou"].includes(card.name) || target.storage.jlsg_manwu_check) {
						return;
					}
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_manwu");
					target.setStorage("jlsg_manwu_check", true);
					const lebu = get.effect(player, get.autoViewAs({ name: "lebu" }, "unsure"), player) / 10,
						shunshou = get.effect(player, { name: "shunshou_copy2" }, target) / 10,
						losHp = get.effect(player, { name: "losehp" }, target) / 10;
					target.removeStorage("jlsg_manwu_check");
					if (player.hasCards("h", card => get.suit(card) === "diamond")) {
						return [1, 0, 1, lebu];
					} else if (upgrade) {
						return [1, shunshou / 2, 1, -shunshou / 2 + losHp];
					}
				},
			},
		},
	},
	jlsg_baiyue: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		filter() {
			return ui.discardPile.hasChildNodes() !== false;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiShouldTrigger(player, jlsgAi.aiSupportScore(player, player, "draw", 2), 0, { threshold: 0.5 });
		},
		async content(event, trigger, player) {
			const names = [];
			while (names.toUniqued().length === names.length) {
				let card = get.discardPile(card => get.color(card) === "red", "random");
				if (!card) {
					game.log("弃牌堆中没有红色牌");
					player.chat("获得了丨木");
					break;
				}
				await player.gain({ cards: [card], animate: "gain2" });
				names.push(card.name);
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (upgrade) {
				player.addSkill(event.name + "_buff");
			}
		},
		subSkill: {
			buff: {
				charlotte: true,
				mark: true,
				intro: {
					content: "你下次造成的伤害或施加的失去体力数值+2",
				},
				trigger: {
					source: "damageBegin1",
					global: "loseHpBegin",
				},
				filter(event, player) {
					if (event.name === "damage") {
						return true;
					}
					return (event.source || event.getParent().player) === player;
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.num += 2;
					game.log(player, "令此次", trigger.name === "damage" ? "伤害" : "体力流失", "数值+2");
					player.removeSkill(event.name);
				},
			},
		},
	},
	jlsg_yinmeng: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.hasCards("h");
		},
		selectCard: [1, Infinity],
		filterCard(card, player) {
			if (!ui.selected.cards.length) {
				return true;
			}
			return ui.selected.cards.every(cardx => get.type2(cardx, player) == get.type2(card, player));
		},
		complexCard: true,
		complexSelect: true,
		check(card) {
			const jlsgAi = lib.jlsg.ai,
				hs = get.selectableCards(),
				cards = ui.selected.cards;
			if (cards?.length && jlsgAi.aiCardsValue(hs, get.player()) <= jlsgAi.aiCardsValue(cards, get.player())) {
				return 0;
			}
			return jlsgAi.aiSpendCardScore(card, get.player());
		},
		filterTarget(card, player, target) {
			return target != player && target.hasSex("male");
		},
		discard: false,
		lose: false,
		delay: 0,
		async content(event, trigger, player) {
			const {
				cards,
				targets: [target],
			} = event;
			const type = get.type2(cards[0]);
			await player.give(cards, target);
			const num = target.countCards("h", card => get.type2(card) === type);
			if (num > 0) {
				await player.draw({ num });
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (upgrade) {
				const { bool } = await player
					.chooseBool({
						prompt: get.prompt(event.name, target),
						prompt2: `令其弃置所有类别不为${get.translation(type)}的手牌`,
						ai(event, player) {
							const [target] = event.targets,
								jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiAttitude(player, target) < 0 && jlsgAi.aiTargetScore(player, target, "disrupt") > 0;
						},
					})
					.forResult();
				if (bool) {
					await target.modedDiscard(target.getDiscardableCards(target, "h", card => get.type2(card) != type));
				}
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support") + 1;
			},
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai;
					return 0.5 + (jlsgAi.aiNeedDefend(player) ? -1 : 0);
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						cards = ui.selected.cards;
					if (!cards?.length) {
						return 0;
					}
					const att = jlsgAi.aiAttitude(player, target);
					if (att > 0) {
						return 0.5 + jlsgAi.aiCardsValue(cards, target) * 0.15 + target.countCards("h", card => get.type2(card) == get.type2(cards[0])) * 0.3;
					}
					return -(0.5 + jlsgAi.aiCardsValue(cards, target) * 0.15);
				},
			},
		},
	},
	jlsg_xiwu: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		onremove: true,
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "useCardAfter" },
		filter(event, player) {
			if (
				event.card.name != "sha" ||
				game.hasPlayer2(current => {
					return current.hasHistory("damage", evt => evt.num > 0 && evt.card === event.card);
				})
			) {
				return false;
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_xiwu");
			if (upgrade) {
				return true;
			}
			return !player.hasStorage("jlsg_xiwu", 3);
		},
		prompt2(event, player) {
			return get.skillInfoTranslation("jlsg_xiwu", player).slice(21);
		},
		frequent: "check",
		check(event, player) {
			return lib.jlsg.ai.aiSupportScore(player, player, "draw") > 0;
		},
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (upgrade) {
				await player.draw({ num: 3 });
			}
			if (player.getStorage(event.name, 0) < 3) {
				let num = player.getStorage(event.name, 0);
				player.setStorage(event.name, ++num, true);
			}
		},
		group: "jlsg_xiwu_effect",
		subSkill: {
			effect: {
				charlotte: true,
				mod: {
					cardUsable(card, player, num) {
						if (player.getStorage("jlsg_xiwu", 0) > 0 && card.name == "sha") {
							return Infinity;
						}
					},
				},
				trigger: {
					player: "useCard",
				},
				filter(event, player) {
					return event.card.name == "sha" && player.getStorage("jlsg_xiwu", 0) > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const storage = player.getStorage("jlsg_xiwu", 0);
					/*
					if (storage > 0) {
						trigger.addCount = false;
						const stat = player.getStat().card,
							name = trigger.card.name;
						if (typeof stat[name] == "number") {
							stat[name]--;
						}
					}
					 */
					if (storage > 1) {
						trigger.baseDamage++;
					}
					if (storage > 2) {
						trigger.directHit = game.filterPlayer2();
					}
				},
			},
		},
	},
	jlsg_juelie: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "damageEnd",
			source: "damageSource",
		},
		usable: 1,
		filter(event, player, name) {
			if (event.num <= 0) {
				return false;
			}
			if (!event.source?.isIn() || !event.player.isIn() || event.source == event.player) {
				return false;
			}
			let target = name === "damageEnd" ? event.source : event.player;
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_juelie");
			if (!upgrade && name === "damageEnd") {
				return false;
			}
			return target.hasDiscardableCards(target, "h");
		},
		logTarget(event, player, name) {
			return name === "damageEnd" ? event.source : event.player;
		},
		prompt2(event, player, name) {
			const target = name === "damageEnd" ? event.source : event.player;
			const num = Math.min(target.countDiscardableCards(target, "h"), player.countCards("h"));
			return `令其随机弃置${num}张手牌`;
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			const num = Math.min(target.countDiscardableCards(target, "h"), player.countCards("h"));
			await target.randomDiscard({ num });
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			effect: {
				target(card, player, target) {
					if (get.tag(card, "damage")) {
						if (player.hasSkillTag("jueqing", false, target)) {
							return [1, -2];
						}
						if (!target.hasFriend()) {
							return;
						}
						if (get.attitude(player, target) > 0) {
							return;
						}
						const num = Math.min(player.countDiscardableCards(player, "h"), target.countCards("h"));
						return [1, 0, 1, -num];
					}
				},
				player(card, player, target) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_juelie");
					if (!upgrade) {
						return;
					}
					if (get.tag(card, "damage")) {
						if (player.hasSkillTag("jueqing", false, target)) {
							return [1, -2];
						}
						if (!target.hasFriend()) {
							return;
						}
						if (get.attitude(player, target) > 0) {
							return;
						}
						const num = Math.min(player.countCards("h"), target.countDiscardableCards(target, "h"));
						return [1, 0, 1, -num];
					}
				},
			},
		},
	},
	jlsg_fangxin: {
		audio: "ext:极略/audio/skill:2",
		srlose: true,
		enable: "chooseToUse",
		filter(event, player) {
			const tao = get.autoViewAs({ name: "tao" }, []);
			if (!event.filterCard(tao, player, event)) {
				return false;
			}
			return (player.canAddJudge("bingliang") && player.countCards("he", card => get.suit(card) == "club")) || (player.canAddJudge("lebu") && player.countCards("he", card => get.suit(card) == "diamond"));
		},
		viewAs: "tao",
		position: "he",
		filterCard(card, player, target) {
			if (get.suit(card, player) == "club") {
				return player.canAddJudge("bingliang");
			} else if (get.suit(card, player) == "diamond") {
				return player.canAddJudge("lebu");
			}
			return false;
		},
		filterTarget(card, player, target) {
			if (get.event().type == "dying") {
				return target == get.event().dying;
			}
			return player == target;
		},
		selectTarget: -1,
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		discard: false,
		lose: false,
		log: false,
		async precontent(event, trigger, player) {
			const card = event.result.cards[0];
			event.result.cards = [];
			player.logSkill("jlsg_fangxin");
			let name;
			if (get.suit(card) == "diamond") {
				name = "lebu";
			} else {
				name = "bingliang";
			}
			await player.addJudge(name, [card]);
		},
		ai: {
			threaten: 1.5,
			save: true,
			order: 9,
			result: {
				player(player) {
					const lebu = get.autoViewAs({ name: "lebu" }, "unsure"),
						bingliang = get.autoViewAs({ name: "bingliang" }, "unsure");
					return Math.max(get.effect(player, lebu, player, player), get.effect(player, bingliang, player, player)) - (lib.jlsg.ai.aiNeedDefend(player) ? 1 : 0);
				},
				target(player, target) {
					return lib.jlsg.ai.aiSaveScore(player, target, get.event().source) + lib.jlsg.ai.aiAidScore(player, target, "recover");
				},
			},
		},
	},
	jlsg_xiyu: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "phaseBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget("细语：弃置一名角色的一张牌，然后该角色进行1个额外的出牌阶段", (card, player, target) => {
					return target.countDiscardableCards(player, "he");
				})
				.set("ai", target => {
					const player = get.player(),
						jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiTargetScore(player, target, "support") + jlsgAi.aiSupportScore(player, target, "draw", 2) + (jlsgAi.aiAttitude(player, target) > 0 ? 1 : -5);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
			} = event;
			await player.discardPlayerCard("he", target, true);
			await target.phaseUse();
		},
	},
	jlsg_wanrou: {
		audio: "ext:极略/audio/skill:1",
		mod: {
			aiUseful(player, card, num) {
				if (get.suit(card) == "diamond") {
					if (get.type(card) == "delay") {
						return 1;
					}
					return 0;
				}
			},
		},
		srlose: true,
		trigger: {
			player: "loseAfter",
			global: ["loseAsyncAfter", "cardsDiscardAfter", "equipAfter", "addJudgeAfter", "addToExpansionAfter"],
		},
		getCheck(event, player) {
			if (event.name == "cardsDiscard") {
				//useCard,judge
				const evt = event.getParent();
				if (evt.name != "orderingDiscard" || evt.relatedEvent?.player != player) {
					return [];
				}
				const relatedEvent = evt.relatedEvent;
				let loses = player
					.getHistory("lose", evtx => relatedEvent == (evtx.relatedEvent || evtx.getParent()))
					.map(evtx => {
						const getl = evtx.getl(player);
						if (!getl) {
							return [];
						}
						let cards = getl.js || [];
						if (getl.cards2?.length) {
							cards.addArray(getl.cards2.filter(card => get.suit(card, player) == "diamond"));
						}
						return cards;
					})
					.flat();
				loses = event.getd(player).filter(card => loses.includes(card));
				return loses;
			}
			const cards = event.getd(player, "js").concat(event.getd(player, "cards2").filter(card => get.suit(card, player) == "diamond"));
			const getl = event.getl(player);
			const loses = (getl?.js || []).concat((getl?.cards2 || []).filter(card => get.suit(card, player) == "diamond"));
			return cards.filter(card => loses.includes(card));
		},
		getIndex(event, player) {
			const cards = get.info("jlsg_wanrou").getCheck(event, player);
			return cards;
		},
		filter(event, player, name, card) {
			return card;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###${get.prompt("jlsg_wanrou")}###令一名角色摸一张牌`)
				.set("ai", target => {
					const player = get.player(),
						jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiAidScore(player, target, "draw", 1) + jlsgAi.aiTargetScore(player, target, "support") * 0.3;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await event.targets[0].draw(1);
		},
		ai: {
			threaten: 0.7,
			effect: {
				player(card, player, target) {
					if (get.suit(card) == "diamond" && get.type(card) != "delay") {
						return [1, 1];
					}
				},
				target(card, player, target) {
					if (get.type(card) == "delay") {
						return [1, 1];
					}
				},
			},
		},
	},
	jlsg_zhouyan: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		usable: 1,
		enable: "phaseUse",
		filterTarget(card, player, target) {
			return true;
		},
		prompt: "舟焰：令一名角色摸一张牌，然后你视为对其使用一张【火攻】",
		async content(event, trigger, player) {
			const {
					targets: [target],
				} = event,
				huogong = get.autoViewAs({ name: "huogong" }, []);
			while (true) {
				await target.draw(1);
				let next;
				if (player.canUse(huogong, target)) {
					next = player.useCard(huogong, target);
					await next;
				}
				let check = player.hasHistory("sourceDamage", evt => {
					if (evt.num <= 0 || evt.card?.name != "huogong") {
						return false;
					}
					return evt.getParent("useCard") == next;
				});
				if (!check || !target.isIn()) {
					break;
				}
				const result = await player
					.chooseBool(`是否继续对${get.translation(target)}发动【舟焰】？`)
					.set("ai", (event, player) => {
						const [target] = event.targets;
						return get.info("jlsg_zhouyan").aiUseScore(player, target) > 0;
					})
					.forResult();
				if (!result.bool) {
					break;
				} else {
					player.logSkill(event.name, [target]);
				}
			}
		},
		group: ["jlsg_zhouyan_damage"],
		subSkill: {
			damage: {
				audio: "jlsg_zhouyan",
				trigger: { source: "damageSource" },
				filter(event, player) {
					if (event.num <= 0) {
						return false;
					}
					return event.card?.name == "huogong";
				},
				prompt(event, player) {
					return get.prompt("jlsg_zhouyan");
				},
				prompt2: "你可以摸一张牌",
				check(event, player) {
					return get.effect(player, { name: "draw" }, player, player) > 0;
				},
				async content(event, trigger, player) {
					await player.draw(1);
				},
			},
		},
		/** 舟焰继续火攻收益：友方按摸牌收益，敌方按火伤与斩杀收益 */
		aiUseScore(player, target) {
			const jlsgAi = lib.jlsg.ai,
				att = jlsgAi.aiAttitude(player, target);
			if (att > 0) {
				return 1 + jlsgAi.aiAidScore(player, target, "draw", 1) * 0.5;
			}
			if (att < 0) {
				return jlsgAi.aiOffenseScore(player, target, 1, "fire") + (jlsgAi.aiLethal(target, 1) ? 3 : 0) - 1;
			}
			return 0;
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 1;
			},
			fireattack: true,
			result: {
				player: 0,
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						att = jlsgAi.aiAttitude(player, target);
					if (player == target) {
						return 1;
					}
					if (att > 0) {
						return 1 + jlsgAi.aiAidScore(player, target, "draw", 1) * 0.3;
					}
					return -(1 + Math.max(0, jlsgAi.aiOffenseScore(player, target, 1, "fire")) * 0.3 + (jlsgAi.aiLethal(target, 1) ? 2 : 0));
				},
			},
		},
	},
	jlsg_zhaxiang: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: "phaseUse",
		filterCard(card, player, event) {
			return true;
		},
		filterTarget(card, player, target) {
			return player != target;
		},
		check(card) {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai,
				surplusSha = player.countCards("h", "sha") > player.getCardUsable("sha", true),
				overflow = player.needsToDiscard() || player.countCards("h") > player.hp;
			if (card.name == "sha" && (surplusSha || overflow)) {
				const foe = jlsgAi.aiBestTarget(
					player,
					game.filterPlayer(cur => cur != player),
					"attack"
				);
				if (foe && jlsgAi.aiOffenseScore(player, foe, 1, "fire") > 0) {
					return jlsgAi.aiSpendCardScore(card, player) + 2;
				}
			}
			return overflow ? jlsgAi.aiSpendCardScore(card, player) - 1 : 0;
		},
		discard: false,
		loseTo: "ordering",
		async content(event, trigger, player) {
			const {
				cards,
				targets: [target],
			} = event;
			game.broadcastAll(
				(card, player) => {
					let cardx = card.copy("thrown");
					if (lib.config.cardback_style !== "default") {
						cardx.style.transitionProperty = "none";
						ui.refresh(cardx);
						cardx.classList.add("infohidden");
						ui.refresh(cardx);
						cardx.style.transitionProperty = "";
					} else {
						cardx.classList.add("infohidden");
					}
					cardx.style.transform = "perspective(600px) rotateY(180deg) translateX(0)";
					_status.jlsg_zhaxiangNode = cardx;
					player.$throwordered2(_status.jlsg_zhaxiangNode);
				},
				cards[0],
				player
			);
			await game.delay();
			const result = await target
				.chooseToGive(player, "交给" + get.translation(player) + "一张牌，或展示并获得诈降牌。")
				.set("ai", card => {
					const player = get.player(),
						target = get.event().target,
						jlsgAi = lib.jlsg.ai;
					if (["sha", "jiu", "tao"].includes(card.name)) {
						return -1;
					}
					return jlsgAi.aiSpendCardScore(card, player) - jlsgAi.aiDamageScore(player, target, 1, "fire") * 0.3 - 2;
				})
				.forResult();
			game.broadcastAll(() => {
				ui.create.cardSpinning(_status.jlsg_zhaxiangNode);
				delete _status.jlsg_zhaxiangNode;
			});
			await game.delayx(3);
			if (!result?.bool || !result?.cards?.length) {
				await target.showCards(cards).set("triggeronly", true);
				await target.gain(cards, "gain2");
				if (cards[0].name == "sha") {
					const sha = get.autoViewAs({ name: "sha", nature: "fire" }, []);
					if (player.canUse(sha, target, false)) {
						await player.useCard(sha, target, false).set("directHit", [target]);
					}
				}
			} else {
				await game.cardsDiscard(cards);
				game.broadcastAll(() => ui.clear());
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 3;
			},
			fireattack: true,
			result: {
				player(player) {
					return 0.5 + (lib.jlsg.ai.aiNeedDefend(player) ? -0.5 : 0);
				},
				target(player, target) {
					const card = ui.selected.cards[0];
					if (!card) {
						return 0;
					}
					const jlsgAi = lib.jlsg.ai;
					if (card.name == "sha") {
						const effect = jlsgAi.aiOffenseScore(player, target, 1, "fire") + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
						return effect > 0 ? -Math.min(6, 1 + effect * 0.4) : 0;
					}
					return -1;
				},
			},
		},
	},

	jlsg_shixue: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "shaBegin" },
		frequent: true,
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiSupportScore(player, player, "draw", 2) > 0 || jlsgAi.aiNeedDefend(player);
		},
		async content(event, trigger, player) {
			await player.draw(2);
			trigger.card.jlsg_shixue = true;
		},
		group: "jlsg_shixue_miss",
		subSkill: {
			miss: {
				trigger: { player: "shaMiss" },
				filter(event) {
					return event.card.jlsg_shixue;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					await player.chooseToDiscard(2, true, "he");
				},
			},
		},
	},
	jlsg_guoshi: {
		audio: "ext:极略/audio/skill:2",
		srlose: true,
		trigger: { global: "phaseJieshuBegin" },
		filter() {
			return get.info("jlsg_guoshi").getCards().length > 0;
		},
		async cost(event, trigger, player) {
			const cards = get.info(event.skill).getCards();
			const result = await player
				.chooseCardButton(get.prompt("jlsg_guoshi", trigger.player), cards)
				.set("prompt2", "令其获得一张牌")
				.set("target", trigger.player)
				.set("ai", function (button) {
					const player = get.player(),
						target = get.event().target,
						jlsgAi = lib.jlsg.ai;
					if (jlsgAi.aiAttitude(player, target) > 0) {
						return get.value(button.link, target) + (target.isWounded() && button.link.name == "tao" ? 4 : 0);
					}
					return -jlsgAi.aiCardWeight(button.link, target, player) * 0.5;
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				targets: [trigger.player],
				cards: result?.links || [],
			};
		},
		async content(event, trigger, player) {
			await trigger.player.gain(event.cards, "gain2");
			if (trigger.player.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
		},
		getCards() {
			let cards = game
				.getGlobalHistory("cardMove", evt => {
					if (evt.type == "discard") {
						return true;
					} else if (evt.name != "cardsDiscard") {
						return false;
					}
					let evtx = evt.getParent()?.relatedEvent;
					return evtx?.name == "judge";
				})
				.map(evt => evt.getd())
				.flat();
			return [...new Set(cards)].filterInD("d");
		},
		group: ["jlsg_guoshi_guanxing"],
		subSkill: {
			guanxing: {
				audio: "jlsg_guoshi",
				trigger: { global: "phaseZhunbeiBegin" },
				prompt: "是否发动【国士】观看牌顶的牌？",
				frequent: true,
				check() {
					return true;
				},
				async content(event, trigger, player) {
					await player.chooseToGuanxing(2).set("prompt", "国士：点击或拖动将牌移动到牌堆顶或牌堆底");
				},
			},
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_yingcai: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "phaseDrawBegin1" },
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return event.num <= 2 && jlsgAi.aiSupportScore(player, player, "draw", 2) > 0;
		},
		filter(event, player) {
			return !event.numFixed && event.num > 0;
		},
		async content(event, trigger, player) {
			trigger.changeToZero();
			const suits = [],
				cards = [];
			let timeout = 50;
			while (suits.length < 3 && timeout > 0) {
				const next = player.showCards(get.cards(1), undefined, true, false).set("clearArena", false);
				await next;
				const {
					cards: [card],
				} = next;
				let suit = get.suit(card, false);
				suits.add(suit);
				if (suits.length <= 2) {
					cards.add(card);
				} else {
					timeout--;
					await game.cardsDiscard(card);
					game.log(card, "被弃置进弃牌堆");
				}
				await game.delayx(2);
			}
			if (cards.length) {
				await player.gain({ cards, animate: "gain2" });
			}
			game.broadcastAll(() => ui.clear());
		},
	},
	jlsg_weibao: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.countCards("h") > 0;
		},
		filterTarget(card, player, target) {
			return player != target;
		},
		filterCard: true,
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		discard: false,
		delay: false,
		loseTo: "cardPile",
		insert: true,
		async content(event, trigger, player) {
			const {
				targets: [target],
				cards,
			} = event;
			game.addCardKnower(cards, player);
			player.$throw(1, 1000);
			game.log(player, "将一张牌置于了牌堆顶");
			await game.delayx();
			const result = await target
				.chooseControl("heart2", "diamond2", "club2", "spade2")
				.set("ai", function (event) {
					switch (Math.floor(event.getRand() * 6)) {
						case 0:
							return "heart2";
						case 1:
						case 4:
						case 5:
							return "diamond2";
						case 2:
							return "club2";
						case 3:
							return "spade2";
					}
				})
				.forResult();
			game.log(target, "选择了" + get.translation(result.control));
			const choice = result.control;
			target.popup(choice);
			const draw = await target.draw(1).forResult();
			const drawCards = draw.cards;
			if (!drawCards?.length) {
				return;
			}
			await target.showCards(drawCards);
			if (get.suit(drawCards[0]) + "2" != choice) {
				await target.damage(1, player);
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 1;
			},
			result: {
				player(player) {
					return lib.jlsg.ai.aiNeedDefend(player) ? -0.5 : 0;
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						gain = jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0),
						cost = jlsgAi.aiCardsValue(player.getCards("h"), player) / Math.max(1, player.countCards("h"));
					return -Math.max(0.5, gain * 0.4 + 1 - cost * 0.3);
				},
			},
		},
	},
	jlsg_choulve: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.countCards("h") > 1 && game.countPlayer(p => p != player) >= 2;
		},
		filterCard: true,
		selectCard: 2,
		check(card) {
			const player = get.player();
			if (!ui.selected.cards.length) {
				return player.getUseValue(card, true, false);
			}
			if (card.number < ui.selected.cards[0].number) {
				return lib.jlsg.ai.aiSpendCardScore(card, player);
			}
			return 0;
		},
		filterTarget(card, player, target) {
			return player != target;
		},
		selectTarget: 2,
		targetprompt: ["先拿牌", "后拿牌"],
		discard: false,
		lose: false,
		prepare(cards, player, targets) {
			player.$give(1, targets[0]);
			player.$give(1, targets[1]);
		},
		multitarget: true,
		async content(event, trigger, player) {
			const {
				targets: [target1, target2],
				cards: [card1, card2],
			} = event;
			await target1.gain(card1);
			await target2.gain(card2);
			await target1.showCards(card1);
			await target2.showCards(card2);
			const number1 = get.number(card1, false),
				number2 = get.number(card2, false);
			if (number1 == number2) {
				return;
			}
			let user, target;
			if (number1 > number2) {
				user = target1;
				target = target2;
			} else {
				user = target2;
				target = target1;
			}
			const next = user.useCard(get.autoViewAs({ name: "sha" }, []), target, false, "noai");
			player
				.when({ global: "useCardAfter" })
				.filter(evt => evt == next)
				.then(async (event, trigger, player) => {
					if (
						game.hasPlayer2(current => {
							return current.hasHistory("sourceDamage", evt => {
								if (evt.num <= 0 || evt.card?.name != "sha") {
									return false;
								}
								return evt.getParent("useCard") == trigger;
							});
						})
					) {
						await player.draw(1);
					}
				});
			await next;
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 1;
			},
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai;
					if (player.countCards("h") > player.hp) {
						return 1;
					}
					return jlsgAi.aiNeedDefend(player) ? -6 : -3;
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						card1 = ui.selected.cards[0],
						card2 = ui.selected.cards[1];
					if (card1 && card2 && card1.number == card2.number) {
						return 0;
					}
					if (!ui.selected.targets.length) {
						return jlsgAi.aiTargetScore(player, target, "attack") / 3;
					}
					return -(1 + Math.max(0, jlsgAi.aiOffenseScore(ui.selected.targets[0], target, 1)) * 0.3);
				},
			},
		},
	},
	jlsg_jiexi: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		filter(event, player) {
			return game.hasPlayer(curr => get.info("jlsg_jiexi").filterTarget(null, player, curr));
		},
		filterTarget(card, player, target) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_jiexi");
			let bool = player.getStorage("jlsg_jiexi_used", []).length;
			if (upgrade) {
				bool = player.hasStorage("jlsg_jiexi_used", target);
			}
			return target != player && target.countCards("he") && !bool;
		},
		async content(event, trigger, player) {
			player.addTempSkill(`${event.name}_used`, ["phaseBeginStart", "phaseUseAfter", "phaseAfter"]);
			const target = event.target;
			player.markAuto(`${event.name}_used`, [target]);
			let result = await player
				.gainPlayerCard({
					position: "he",
					target: target,
					forced: true,
				})
				.forResult();
			if (["sha", "juedou"].includes(result.cards[0].name)) {
				await player.chooseUseTarget({
					card: result.cards[0],
					addCount: false,
					nodistance: true,
					targets: [target],
				});
			}
			if (target.countCards("h")) {
				let result1 = await player
					.chooseBool({
						prompt: `是否与${get.translation(target)}拼点`,
						ai(event, player) {
							const jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiAttitude(player, event.target) < 0 && jlsgAi.aiCompareWinRate(player, event.target) >= 0.5;
						},
					})
					.forResult();
				if (result1?.bool) {
					let result2 = await player
						.chooseToCompare(target, card => {
							let player = get.owner(card),
								source = get.event().player;
							let att = get.attitude(player, source);
							let num = get.number(card, player);
							if (att > 0 && player.hasSkillTag("noh")) {
								return -num;
							}
							return num;
						})
						.forResult();
					if (result2.bool) {
						player.unmarkAuto(`${event.name}_used`, [target]);
						if (target.hasGainableCards(player, "he")) {
							const { cards } = await player
								.gainPlayerCard({
									position: "he",
									target: target,
									forced: true,
								})
								.forResult();
							if (cards?.length) {
								if (["sha", "juedou"].includes(cards[0].name)) {
									await player.chooseUseTarget({
										card: cards[0],
										addCount: false,
										nodistance: true,
										targets: [target],
									});
								}
							}
						}
					}
				}
			}
		},
		subSkill: {
			used: {
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: "劫",
				intro: {
					name: "劫袭",
					mark(dialog, storage) {
						let str = storage.map(char => get.translation(char)).join("，");
						if (str.length) {
							dialog.addText(`已对${str}发动过劫袭`);
						} else {
							dialog.addText("未发动过劫袭");
						}
					},
				},
			},
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 6;
			},
			result: {
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						cards = target.getCards("he"),
						num = target.hasSkillTag("noh") ? 1 : 0;
					return -(0.5 + jlsgAi.aiCardsValue(cards, player) * 0.15 + jlsgAi.aiTargetScore(player, target, "disrupt") * 0.2 + num);
				},
			},
		},
	},
	jlsg_youxia: {
		audio: "ext:极略/audio/skill:2",
		srlose: true,
		trigger: {
			global: ["phaseZhunbeiBegin"],
		},
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		filter(event, player) {
			return event.skill != "jlsg_youxia";
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				sha = get.autoViewAs({ name: "sha", jlsg_youxia: true }, []),
				targets = game.filterPlayer(cur => cur != player && player.canUse(sha, cur));
			const foe = jlsgAi.aiBestTarget(player, targets, "attack");
			return !!foe && jlsgAi.aiShouldTrigger(player, jlsgAi.aiOffenseScore(player, foe, 1) + (jlsgAi.aiLethal(foe, 1) ? 3 : 0), 0, { threshold: 0.5 });
		},
		async content(event, trigger, player) {
			await player.turnOver();
			let card = get.autoViewAs({ name: "sha", jlsg_youxia: true }, []);
			await player.chooseUseTarget({
				card: card,
				addCount: false,
				nodistance: true,
			});
		},
		group: ["jlsg_youxia_sha", "jlsg_youxia_phase", "jlsg_youxia_effect"],
		subSkill: {
			sha: {
				trigger: {
					global: ["damageAfter"],
				},
				forced: true,
				filter(event, player) {
					return event.card?.jlsg_youxia;
				},
				async content(event, tigger, player) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_youxia");
					if (upgrade) {
						await player.draw();
					}
					player.setStorage("jlsg_youxia_phase", "yes", true);
				},
			},
			phase: {
				trigger: {
					global: ["phaseAnyAfter"],
				},
				forced: true,
				onremove: true,
				filter(event, player) {
					return player.getStorage("jlsg_youxia_phase") == "yes";
				},
				async content(event, trigger, player) {
					player.setStorage("jlsg_youxia_phase", "no", true);
					let next = player.phaseUse();
					trigger.after.push(next);
				},
			},
			effect: {
				trigger: {
					target: ["useCardToTargeted"],
				},
				filter(event, player) {
					return player.isTurnedOver() && ["sha", "juedou"].includes(event.card.name);
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.targets.remove(player);
					trigger.excluded.add(player);
				},
				ai: {
					effect: {
						target(card, player, target) {
							if (["sha", "juedou"].includes(card.name) && target.isTurnedOver()) {
								return [0, 0];
							}
						},
					},
				},
			},
		},
	},
	jlsg_dailao: {
		audio: "ext:极略/audio/skill:2",
		srlose: true,
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return game.hasPlayer(current => current != player);
		},
		filterTarget(cards, target, player) {
			return player != target;
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
			} = event;
			await player.turnOver();
			await target.turnOver();
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.1);
			}
			const result = await player
				.chooseToDiscard("he")
				.set("prompt2", `或点「取消」，令你与${get.translation(target)}各摸一张牌`)
				.set("ai", card => {
					const player = get.player(),
						target = get.event().target,
						jlsgAi = lib.jlsg.ai,
						att = jlsgAi.aiAttitude(player, target);
					let unusefulness = jlsgAi.aiSpendCardScore(card, player) - 2;
					if (att == 0) {
						return -1;
					}
					if (!player.hasSkill("jlsg_ruya")) {
						if (att > 0) {
							return unusefulness;
						}
						return unusefulness + jlsgAi.aiCardsValue(target.getCards("he"), player) * 0.15;
					}
					if (att < 0 || target.countDiscardableCards(player, "h") != target.countCards("h")) {
						return -1;
					}
					if (target.isTurnedOver() && target.countCards("h") == 1) {
						unusefulness += 8;
					}
					return unusefulness;
				})
				.set("target", target)
				.forResult();
			if (result.bool) {
				target.addExpose(0.1);
				await target.chooseToDiscard("he", true);
			} else {
				await game.asyncDraw([player, target]);
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "disrupt") + 6;
			},
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai;
					return player.isTurnedOver() ? 5 : jlsgAi.aiNeedDefend(player) ? -1.5 : -3.5;
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					if (target.hasSkillTag("noturn")) {
						return 0;
					}
					return -(target.isTurnedOver() ? -5 : jlsgAi.aiTargetScore(player, target, "disrupt") * 0.4 + (jlsgAi.aiNeedDefend(player) ? 1 : 3.5));
				},
			},
		},
	},
	jlsg_youdi: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: ["chooseToUse", "chooseToRespond"],
		filterCard(card, player, event) {
			return false;
		},
		selectCard: -1,
		viewAs: { name: "shan" },
		viewAsFilter(player) {
			return player.isTurnedOver();
		},
		prompt: "你可以将武将牌翻至正面朝上，视为使用或打出一张【闪】",
		check() {
			return true;
		},
		log: false,
		async precontent(event, trigger, player) {
			player.logSkill("jlsg_youdi");
			await player.turnOver();
		},
		ai: {
			respondShan: true,
			skillTagFilter(player) {
				return player.isTurnedOver();
			},
		},
		group: "jlsg_youdi_shaMiss",
		subSkill: {
			shaMiss: {
				audio: "jlsg_youdi",
				trigger: { player: "useCard" },
				filter(event, player) {
					if (event.card.name != "shan") {
						return false;
					}
					if (!Array.isArray(event.respondTo) || event.respondTo[0] == player) {
						return false;
					}
					return get.name(event.respondTo[1], player) == "sha";
				},
				async cost(event, trigger, player) {
					const target = trigger.respondTo[0];
					event.result = await player
						.chooseToDiscard(get.prompt("jlsg_youdi", target), "he", [1, target.countCards("he")])
						.set("chooseonly", true)
						.set("logSkill", [event.skill, target])
						.set("ai", card => (get.event().check ? lib.jlsg.ai.aiSpendCardScore(card, get.player()) - 2 : 0))
						.set("check", lib.jlsg.ai.aiTargetScore(player, target, "disrupt") > 0)
						.forResult();
					if (event.result?.bool) {
						event.result.targets = [target];
					}
				},
				popup: false,
				async content(event, trigger, player) {
					await player.discard(event.cards);
					const [target] = event.targets;
					const num = Math.min(event.cards.length, target.countDiscardableCards(target, "he"));
					await target.chooseToDiscard(num, "he", true);
				},
			},
		},
	},
	jlsg_ruya: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (player.countCards("h")) {
				return false;
			}
			const evt = event.getl?.(player);
			return evt?.player == player && evt?.hs?.length > 0;
		},
		frequent: true,
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiSupportScore(player, player, "draw", player.maxHp) - 2 > 0 || jlsgAi.aiNeedDefend(player);
		},
		async content(event, trigger, player) {
			await player.turnOver();
			await player.drawTo(player.maxHp);
		},
		ai: {
			threaten: 0.8,
			noh: true,
			skillTagFilter(player, tag) {
				if (tag == "noh") {
					if (player.countCards("h") != 1) {
						return false;
					}
				}
			},
			effect: {
				player_use(card, player, target) {
					if (player.countCards("h") === 1) {
						return [1, 0.8];
					}
				},
				target(card, player, target) {
					if (get.tag(card, "loseCard") && target.countCards("h") === 1) {
						return 0.5;
					}
				},
			},
		},
	},
	jlsg_quanheng: {
		srlose: true,
		audio: "ext:极略/audio/skill:1",
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		enable: "phaseUse",
		hiddenCard(player, name) {
			const hs = player.getCards("h", card => {
					const mod2 = game.checkMod(card, player, get.event(), "unchanged", "cardEnabled2", player);
					if (mod2 != "unchanged") {
						return mod2;
					}
					return true;
				}),
				used = player.getHistory("useSkill", evt => evt.skill == "jlsg_quanheng_backup").length;
			if (hs.length) {
				hs.sort((a, b) => get.value(a, player) - get.value(b, player));
			}
			if (hs.length < used || !["sha", "wuzhong"].includes(name)) {
				return false;
			}
			return true;
		},
		onChooseToUse(event) {
			if (game.online) {
				return;
			}
			const player = event.player;
			const hs = player.getCards("h", card => {
					const mod2 = game.checkMod(card, player, event, "unchanged", "cardEnabled2", player);
					if (mod2 != "unchanged") {
						return mod2;
					}
					return true;
				}),
				used = player.getHistory("useSkill", evt => evt.skill == "jlsg_quanheng_backup").length;
			if (hs.length) {
				hs.sort((a, b) => get.value(a, player) - get.value(b, player));
			}
			if (hs.length < used || ["sha", "wuzhong"].every(name => !lib.inpile.includes(name))) {
				return;
			}
			const list = get.inpileVCardList(info => {
				if (!["sha", "wuzhong"].includes(info[2])) {
					return false;
				}
				const card = get.autoViewAs({ name: info[2], nature: info[3], isCard: false }, "unsure");
				return event.filterCard(card, player, event);
			});
			event.set("jlsg_quanheng", { vcard: list, hs, used });
		},
		filter: event => event.jlsg_quanheng?.vcard?.length,
		chooseButton: {
			dialog(event) {
				let list = event.jlsg_quanheng.vcard;
				return ui.create.dialog("权衡", [list, "vcard"]);
			},
			filter({ link }, player) {
				const event = get.event().parent,
					card = get.autoViewAs({ name: link[2], nature: link[3], isCard: false }, "unsure");
				return event.filterCard(card, player, event);
			},
			check({ link }) {
				return get.info("jlsg_quanheng").aiVirtualCardScore(link);
			},
			backup(links, player) {
				let num = player.getHistory("useSkill", evt => evt.skill == "jlsg_quanheng_backup").length;
				const backup = get.copy(get.info("jlsg_quanheng_backup"));
				backup.viewAs = { name: links[0][2], nature: links[0][3], isCard: false };
				backup.selectCard = num == 0 ? -1 : [num, num];
				backup.filterCard = lib.filter[num == 0 ? "none" : "all"];
				return backup;
			},
			prompt(links, player) {
				const num = player.getHistory("useSkill", evt => evt.skill == "jlsg_quanheng_backup").length;
				const card = `${get.translation(links[0][3]) || ""}${get.translation(links[0][2])}`;
				if (num == 0) {
					return `视为使用一张${card}`;
				}
				return `将${get.cnNumber(num)}张手牌当作${card}使用`;
			},
		},
		/** 权衡虚拟牌评分：进攻选杀、防守或手牌富余选无中，扣除垫牌成本 */
		aiVirtualCardScore(link) {
			const {
				player,
				parent: {
					jlsg_quanheng: { hs, used },
				},
			} = get.event();
			const jlsgAi = lib.jlsg.ai,
				cost = used ? jlsgAi.aiCardsValue(hs.slice(0, used), player) : 0,
				vcard = get.autoViewAs({ name: link[2], nature: link[3], isCard: false }, "unsure");
			if (link[2] == "sha") {
				const foe = jlsgAi.aiBestTarget(
					player,
					game.filterPlayer(cur => cur != player && player.canUse(vcard, cur)),
					"attack"
				);
				return foe ? jlsgAi.aiOffenseScore(player, foe, 1) + (jlsgAi.aiLethal(foe, 1) ? 3 : 0) - cost * 0.6 : 0;
			}
			return jlsgAi.aiSupportScore(player, player, "draw", 1) * (hs.length <= player.hp ? 1.5 : 1) + 1 - cost * 0.6;
		},
		group: "jlsg_quanheng_effect",
		subSkill: {
			backup: {
				audio: "jlsg_quanheng",
				position: "hs",
				ai1: card => lib.jlsg.ai.aiSpendCardScore(card, get.player()),
				popname: true,
			},
			effect: {
				charlotte: true,
				onremove: true,
				marktext: "权",
				intro: {
					name: "权衡",
					content(storage, player) {
						let obj = {
								wuzhong: "摸牌数",
								sha: "伤害",
							},
							str = [];
						for (let item of ["sha", "wuzhong"]) {
							if (storage[item] > 0) {
								str.push(`你本回合使用的下一张【${get.translation(item)}】的${obj[item]}+${String(storage[item])}`);
							}
						}
						if (!str.length) {
							return;
						}
						return str.join("<br>");
					},
				},
				trigger: {
					player: ["useCardAfter", "useCard", "drawBegin"],
					global: "phaseAfter",
				},
				filter(event, player, name) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_quanheng");
					if (!upgrade) {
						return false;
					}
					const storage = player.getStorage("jlsg_quanheng_effect", { sha: 0, wuzhong: 0 });
					if (name == "phaseAfter") {
						return Object.values(storage).some(i => i > 0);
					} else if (name == "drawBegin") {
						const evt = event.getParent();
						if (evt?.card?.name != "wuzhong" || evt.player != player) {
							return false;
						}
						return storage.wuzhong > 0;
					} else if (name == "useCard") {
						return event.card.name == "sha" && storage.sha > 0;
					}
					return ["sha", "wuzhong"].includes(event.card.name);
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const map1 = {
							useCard: "sha",
							drawBegin: "wuzhong",
						},
						map2 = {
							sha: "baseDamage",
							wuzhong: "num",
						},
						cardname = map1[event.triggername];
					let storage = player.getStorage(event.name, { sha: 0, wuzhong: 0 });
					if (cardname) {
						trigger[map2[cardname]] += storage[cardname];
						storage[cardname] = 0;
					} else if (trigger.name == "useCard") {
						let another = ["sha", "wuzhong"].remove(trigger.card.name)[0];
						storage[another]++;
					} else {
						storage = { sha: 0, wuzhong: 0 };
					}
					player.setStorage(event.name, storage, true);
					if (Object.values(storage).every(i => i == 0)) {
						player.unmarkSkill(event.name);
					}
				},
			},
		},
		ai: {
			order(item, player) {
				const jlsgAi = lib.jlsg.ai,
					p = player || get.player(),
					order = Math.max(...["sha", "wuzhong"].map(i => get.order({ name: i }, p)));
				return order + (jlsgAi.aiScene(p) === "defend" ? 5 : -1);
			},
			result: {
				player(player) {
					return 1 + (lib.jlsg.ai.aiNeedDefend(player) ? 0.5 : 0);
				},
			},
		},
	},
	jlsg_xionglve: {
		srlose: true,
		audio: "ext:极略/audio/skill:2",
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mod: {
			aiOrder(player, card, num) {
				if (_status.currentPhase != player) {
					return;
				}
				const check = get.info("jlsg_xionglve_effect").filter(null, player);
				if (check) {
					return 0;
				}
			},
		},
		marktext: "略",
		intro: {
			markcount: "expansion",
			mark(dialog, content, player) {
				const cards = player.getExpansions("jlsg_xionglve"),
					getNumber = get.info("jlsg_xionglve").getNumber;
				const gain = getNumber(player, "gain"),
					sourceDamage = getNumber(player, "sourceDamage");
				if (gain > 0 || sourceDamage > 0) {
					dialog.addText("本回合记录", true);
					if (gain > 0) {
						dialog.addText(`获得牌数：${gain}`);
					}
					if (sourceDamage > 0) {
						dialog.addText(`造成伤害：${sourceDamage}`);
					}
				}
				if (cards?.length) {
					dialog.addAuto(cards);
				} else {
					dialog.addText("没有卡牌");
				}
			},
		},
		usable: 1,
		trigger: {
			player: "gainAfter",
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			const cards = event.getg?.(player) || [];
			if (player.countCards("h", card => cards.includes(card))) {
				return true;
			}
			return false;
		},
		getNumber(player, name) {
			return player.getHistory(name).reduce((sum, evt) => {
				if (name == "gain") {
					return sum + evt.getg?.(player)?.length;
				}
				return sum + evt.num;
			}, 0);
		},
		async cost(event, trigger, player) {
			const skill = event.skill,
				cards = player.getCards("h", card => trigger.getg(player).includes(card));
			let str = get.skillInfoTranslation(skill, player);
			str = str.slice(0, str.indexOf("每轮限一次"));
			event.result = await player
				.chooseCard(`###${get.prompt(event.name.slice(0, -5))}###${str}`, [1, Infinity])
				.set("complexCard", true)
				.set("filterCard", card => get.event().cards?.includes(card))
				.set("ai", card => {
					const { player, cards, check } = get.event(),
						selectedLength = ui.selected.cards.length;
					if (!check || selectedLength >= player.hp || selectedLength >= cards.length / 2) {
						return 0;
					}
					if (!["basic", "trick"].includes(get.type(card, null, player))) {
						return 0;
					}
					return player.getUseValue(card, true, false);
				})
				.set(
					"check",
					(function () {
						const getNumber = get.info(skill).getNumber,
							num = player.countExpansions("jlsg_xionglve");
						return [(getNumber(player, "gain") + trigger.getg(player).length) / 2, getNumber(player, "sourceDamage")].some(i => num >= i);
					})()
				)
				.set("cards", cards)
				.forResult();
		},
		async content(event, trigger, player) {
			const next = player.addToExpansion(event.cards, "gain2", "log");
			next.gaintag.add("jlsg_xionglve");
			await next;
			player.markSkill(event.name);
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (!upgrade) {
				return;
			}
			let useCards = event.cards
				.filter(card => {
					let name = card.name;
					if (!["basic", "trick"].includes(get.type(name))) {
						return false;
					}
					return player.hasUseTarget(card, true, false);
				})
				.reverse();
			if (!useCards.length) {
				return;
			}
			while (useCards.length) {
				const result = await player
					.chooseCardButton("雄略：请选择要使用的牌", useCards)
					.set("ai", ({ link: card }) => {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai;
						return player.getUseValue(card, true, false) * get.order(card, player) + (jlsgAi.aiNeedDefend(player) && card.name == "tao" ? 5 : 0);
					})
					.forResult();
				if (result?.bool && result.links?.length) {
					const card = result.links[0];
					useCards.remove(card);
					await player.chooseUseTarget(true, false, `雄略：视为使用${get.translation(card)}`).set("card", {
						suit: card.suit,
						name: card.name,
						number: card.number,
						nature: card.nature,
						isCard: true,
					});
				} else {
					break;
				}
			}
		},
		group: ["jlsg_xionglve_effect"],
		subSkill: {
			used: {},
			effect: {
				audio: "jlsg_xionglve",
				trigger: { player: "phaseEnd" },
				filter(event, player) {
					if (player.hasSkill("jlsg_xionglve_used")) {
						return false;
					}
					const num = player.countExpansions("jlsg_xionglve"),
						getNumber = get.info("jlsg_xionglve").getNumber;
					if (num == 0) {
						return false;
					}
					const list = [getNumber(player, "gain") / 2, getNumber(player, "sourceDamage")];
					return list.some(i => num == i);
				},
				prompt2: "获得所有“略”并于执行一个额外回合",
				check(event, player) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiShouldTrigger(player, jlsgAi.aiCardsValue(player.getExpansions("jlsg_xionglve"), player) + jlsgAi.aiSupportScore(player, player, "draw", 2), 0, { threshold: 1 });
				},
				async content(event, trigger, player) {
					player.addTempSkill("jlsg_xionglve_used", "roundEnd");
					await player.gain(player.getExpansions("jlsg_xionglve"), "gain2", "fromStorage");
					player.markSkill("jlsg_xionglve");
					player.insertPhase();
				},
			},
		},
		ai: {
			effect: {
				player(card, player, target) {
					if (_status.currentPhase != player) {
						return;
					}
					const check = get.info("jlsg_xionglve_effect").filter(null, player);
					if (check) {
						return [-2, -10];
					}
				},
			},
		},
	},
	jlsg_fuzheng: {
		audio: "ext:极略/audio/skill:1",
		zhuSkill: true,
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			if (!player.hasZhuSkill("jlsg_fuzheng")) {
				return false;
			}
			return game.hasPlayer(current => {
				return current != player && current.group == "wu";
			});
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2("jlsg_fuzheng"), [1, 2], function (card, player, target) {
					return player != target && target.group == "wu";
				})
				.set("ai", target => {
					const player = get.player(),
						jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiTargetScore(player, target, "support") / 3 + jlsgAi.aiSupportScore(player, target, "draw", 1) + (jlsgAi.aiAttitude(player, target) > 0 ? 1 : -5);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			event.targets.sortBySeat(_status.currentPhase);
			for (const target of event.targets) {
				await target.draw(1);
				if (!target.countCards("h")) {
					continue;
				}
				const result = await target.chooseCard("h", true, "选择一张手牌置于牌堆顶").forResult();
				if (result.bool && result.cards?.length) {
					game.log(target, "将一张手牌置于牌堆顶");
					target.$throw(1, 1000);
					await target.lose(result.cards, ui.cardPile, "insert");
				}
			}
		},
	},
	jlsg_jiuzhu: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { global: ["loseAfter", "loseAsyncAfter", "cardsDiscardAfter"] },
		getIndex(event, player) {
			if (event.name == "cardsDiscard") {
				let evt = event.getParent();
				if (evt.name == "orderingDiscard" && evt.relatedEvent) {
					evt = evt.relatedEvent;
					if (!["useCard", "respond"].includes(evt.name) || get.is.convertedCard(evt.card)) {
						return [];
					}
				}
			}
			return event.getd().filterInD("d");
		},
		filter(event, player, name, card) {
			if (!player.countCards("he", card => card.name != "shan")) {
				return false;
			}
			return get.position(card) == "d" && card?.name == "shan";
		},
		async cost(event, trigger, player) {
			const card = event.indexedData;
			event.result = await player
				.chooseToDiscard(`是否发动【救主】替换弃牌堆中的${get.translation(card)}?`, "he", card => card.name != "shan")
				.set("ai", card => {
					const player = get.player(),
						jlsgAi = lib.jlsg.ai;
					if (player.countCards("h", "shan") >= 2) {
						return 0;
					}
					return jlsgAi.aiSpendCardScore(card, player) - 2;
				})
				.set("chooseonly", true)
				.forResult();
		},
		async content(event, trigger, player) {
			const {
				indexedData: card1,
				cards: [card2],
			} = event;
			await player.discard(card2);
			await player.gain(card1, "gain2");
			if (_status.currentPhase && _status.currentPhase != player) {
				const sha = get.autoViewAs({ name: "sha", storage: { jlsg_jiuzhu: true } }, []);
				const result = await player
					.chooseBool(`是否对${get.translation(_status.currentPhase)}使用一张无视防具的杀？`)
					.set("card", sha)
					.set("ai", (event, player) => {
						const target = _status.currentPhase,
							jlsgAi = lib.jlsg.ai;
						return target?.isIn() && jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0) > 0;
					})
					.forResult();
				if (result.bool) {
					await player.useCard(sha, _status.currentPhase, false);
				}
			}
		},
		ai: {
			unequip: true,
			unequip_ai: true,
			skillTagFilter(player, tag, arg) {
				return arg?.card?.storage?.jlsg_jiuzhu == true && arg?.card?.name == "sha";
			},
		},
	},
	jlsg_tuwei: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { global: "cardsDiscardAfter" },
		filter(event, player) {
			let evt = event.getParent();
			if (evt.name != "orderingDiscard" || !evt.relatedEvent) {
				return false;
			}
			evt = evt.relatedEvent;
			if (evt.name != "useCard") {
				return false;
			}
			if (evt.player != player && !evt.targets.includes(player)) {
				return false;
			}
			const criterion0 = evt.card.name == "sha" && !get.is.convertedCard(evt.card),
				criterion1 = player.countDiscardableCards(player, "he", card => get.tag(card, "damage")) > 0;
			return criterion0 && criterion1;
		},
		async cost(event, trigger, player) {
			const evt = trigger.getParent().relatedEvent;
			const targets = evt.targets.slice().concat([evt.player]).unique();
			event.result = await player
				.chooseCardTarget({
					filterCard(card) {
						return get.tag(card, "damage");
					},
					filterTarget(card, player, target) {
						return get.event().targets.includes(target) && target.countDiscardableCards(player, "he");
					},
					selectTarget: [1, 2],
					ai1(card) {
						return lib.jlsg.ai.aiSpendCardScore(card, get.player());
					},
					ai2(target) {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiTargetScore(player, target, "disrupt") + jlsgAi.aiCardsValue(target.getCards("he"), player) * 0.2;
					},
					prompt: get.prompt2("jlsg_tuwei"),
				})
				.set("targets", targets)
				.forResult();
		},
		async content(event, trigger, player) {
			const { targets, cards } = event;
			await player.discard(cards);
			if (targets.length == 1) {
				await player.discardPlayerCard(targets[0], true, [1, 2], "he");
			} else {
				for (const target of targets) {
					await player.discardPlayerCard(target, true, "he");
				}
			}
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_xujin: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { player: "phaseDrawBegin1" },
		forced: true,
		locked: false,
		async content(event, trigger, player) {
			const cards = get.cards(5);
			await game.cardsGotoOrdering(cards);
			await player.showCards(cards, "蓄劲");
			const split = {};
			for (const card of cards) {
				let suit = get.suit(card, false);
				if (!split[suit]) {
					split[suit] = [];
				}
				split[suit].push(card);
			}
			const controlList = [];
			for (const suit in split) {
				if (split[suit].length) {
					controlList.push(lib.translate[suit]);
				}
			}
			const { control: suit } = await player
				.chooseControl(controlList, "cancel2")
				.set("dialog", ["是否发动【蓄劲】？选择一种花色的牌交给一名角色。", cards])
				.set("split", split)
				.set("ai", function () {
					const evt = get.event(),
						player = get.player(),
						jlsgAi = lib.jlsg.ai,
						splitValue = {};
					for (const suit in evt.split) {
						splitValue[suit] = jlsgAi.aiCardsValue(evt.split[suit], player);
					}
					const best = Object.keys(splitValue).sort((a, b) => splitValue[b] - splitValue[a])[0];
					return best && splitValue[best] > (jlsgAi.aiNeedDefend(player) ? 6 : 9) ? lib.translate[best] : "cancel2";
				})
				.forResult();
			if (!suit || suit == "cancel2") {
				return;
			}
			trigger.changeToZero();
			let gain = [];
			for (const suitx in split) {
				if (lib.translate[suitx] == suit) {
					gain = split[suitx];
				}
			}
			const result = await player
				.chooseTarget("选择获得卡牌的目标", true)
				.set("ai", target => {
					const player = get.player(),
						jlsgAi = lib.jlsg.ai,
						cards = get.event().cards;
					return jlsgAi.aiAttitude(player, target) > 0 ? jlsgAi.aiCardsValue(cards, target) * 0.3 + jlsgAi.aiTargetScore(player, target, "support") / 3 : -10;
				})
				.set("cards", gain)
				.forResult();
			if (!result?.bool || !result?.targets?.length) {
				return;
			}
			const {
				targets: [target],
			} = result;
			const next = target.gain(gain, "gain2");
			await next;
			let num = next.cards.length;
			if (num > 0) {
				player.addTempSkill("jlsg_xujin_effect");
				player.setStorage("jlsg_xujin_effect", num, true);
			}
			await game.delay();
		},
		subSkill: {
			effect: {
				onremove: true,
				mark: true,
				intro: {
					content(storage, player) {
						return "出杀次数+" + storage + "，攻击距离为" + storage;
					},
				},
				mod: {
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + player.storage.jlsg_xujin_effect - 1;
						}
					},
					attackRangeBase(player) {
						return player.storage.jlsg_xujin_effect;
					},
				},
			},
		},
		ai: {
			threaten: 1.2,
		},
	},
	jlsg_paoxiao: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		shaRelated: true,
		trigger: { source: "damageSource" },
		filter(event, player) {
			if (event.num <= 0) {
				return false;
			}
			return event.card?.name == "sha";
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiAttitude(player, event.player) <= 0 && event.notLink() && jlsgAi.aiShouldTrigger(player, jlsgAi.aiTargetScore(player, event.player, "attack") * 0.4 + 1, 0, { threshold: 0.5 });
		},
		async content(event, trigger, player) {
			await player.draw(1);
			const result = await player
				.chooseToUse("咆哮：请使用一张【杀】")
				.set("filterCard", function (card, player, event) {
					if (get.name(card, player) !== "sha") {
						return false;
					}
					return lib.filter.filterCard.apply(this, arguments);
				})
				.set("filterTarget", function (card, player, target) {
					return player.canUse(card, target, false, false);
				})
				.forResult();
			if (!result?.bool) {
				await trigger.player.discardPlayerCard(player, "he", true);
			}
		},
	},
	jlsg_benxi: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mod: {
			globalFrom(from, to, distance) {
				const { checkUpgrade } = get.info("_jlsgsr_upgrade");
				const upgrade = checkUpgrade(from, "jlsg_benxi");
				return distance - (upgrade ? 2 : 1);
			},
			aiOrder(player, card, num) {
				if (player.storage.jlsg_benxi_check || get.name(card, player) !== "sha") {
					return num;
				}
				player.setStorage("jlsg_benxi_check", true, true);
				const { checkUpgrade } = get.info("_jlsgsr_upgrade");
				const upgrade = checkUpgrade(player, "jlsg_benxi");
				if (upgrade) {
					num = get.order({ name: "shunshou" }, player) + 0.1;
				} else {
					num = get.order({ name: "guohe" }, player) + 0.1;
				}
				player.removeStorage("jlsg_benxi_check");
				return num;
			},
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "useCardToPlayered",
		},
		filter(event, player) {
			return event.card.name === "sha" && event.target?.isIn() && get.distance(player, event.target) <= 1;
		},
		logTarget: "target",
		forced: true,
		async content(event, trigger, player) {
			const types = ["trick", "basic", "equip"],
				target = trigger.target,
				{ checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (target.hasCards("he")) {
				while (types.length) {
					const type = types.shift();
					const discardCards = target.getDiscardableCards(target, "he", card => get.type2(card, target) === type);
					if (discardCards.length) {
						const next = target.discard({ cards: discardCards });
						await next;
						if (upgrade) {
							const cards = [];
							target.checkHistory("lose", evt => {
								if (evt.getParent() === next) {
									const cards2 = (evt.getl(target).cards2 || []).filterInD("od");
									cards.addArray(cards2);
								}
							});
							if (cards.length) {
								await player.gain({ cards, animate: "gain2" });
							}
						}
						return;
					}
				}
			}
			target.addTempSkill("fengyin");
		},
		ai: {
			effect: {
				player_use(card, player, target) {
					if (get.name(card, player) !== "sha" || get.distance(player, target) > 1) {
						return;
					}
					const cards = target.getDiscardableCards(target, "he");
					if (cards.length) {
						const { checkUpgrade } = get.info("_jlsgsr_upgrade");
						const upgrade = checkUpgrade(player, "jlsg_benxi");
						return [1, upgrade ? cards.length / 5 : 0, 1, -cards.length / 5];
					}
				},
			},
		},
	},
	jlsg_yaozhan: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "useCardAfter",
		},
		filter(event, player) {
			if (event.card.name !== "sha") {
				return false;
			} else if (event.player !== player && !event.targets.includes(player)) {
				return false;
			}
			const targets = event.targets.concat([event.player]).unique();
			targets.remove(player);
			if (!targets.length) {
				return false;
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_yaozhan");
			const { to, from } = player.getStorage("jlsg_yaozhan_used", { to: 0, from: 0 });
			if (event.player === player) {
				return to < (upgrade ? 2 : 1);
			} else if (event.targets.includes(player)) {
				return from < (upgrade ? 2 : 1);
			}
			return false;
		},
		async cost(event, trigger, player) {
			const targets = trigger.targets.concat([trigger.player]).unique();
			targets.remove(player);
			let prompt2 = `你摸两张牌`;
			if (targets.length === 1 || !targets.some(target => target.isIn())) {
				if (targets[0]?.isIn()) {
					prompt2 += `然后${trigger.player === player ? `${get.translation(targets[0])}视为对你` : `你视为对${get.translation(targets[0])}`}使用一张【杀】`;
				}
				const result = await player
					.chooseBool({
						prompt: get.prompt(event.skill, targets[0]?.isIn() ? targets[0] : null),
						prompt2,
						choice: (function () {
							const drawEff = get.effect(player, { name: "draw" }, player, player) * 1.5,
								sha = get.autoViewAs({ name: "sha", isCard: true }, []);
							let shaEff = 0;
							if (targets[0]?.isIn()) {
								if (trigger.player === player && targets[0].canUse(sha, player, false, false)) {
									shaEff = get.effect_use(targets[0], sha, player, player);
								} else if (player.canUse(sha, targets[0], false, false)) {
									shaEff = get.effect_use(player, sha, targets[0], player);
								}
							}
							return lib.jlsg.ai.aiSupportScore(player, player, "draw", 2) + shaEff > (lib.jlsg.ai.aiNeedDefend(player) ? 2 : 0);
						})(),
					})
					.forResult();
				event.result = {
					bool: result?.bool,
					targets,
				};
			} else {
				prompt2 += `然后${trigger.player === player ? `令一名其他角色视为对你` : `你视为对一名其他角色`}使用一张【杀】`;
				event.result = await player
					.chooseTarget({
						prompt: get.prompt(event.skill),
						prompt2,
						filterTarget(card, player, target) {
							return get.event().targets?.includes(target);
						},
						ai(target) {
							const { player, drawEff, sha, to } = get.event(),
								jlsgAi = lib.jlsg.ai;
							let shaEff = 0;
							if (to && target.canUse(sha, player, false, false)) {
								shaEff = -jlsgAi.aiOffenseScore(target, player, 1);
							} else if (player.canUse(sha, target, false, false)) {
								shaEff = jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
							}
							return drawEff + shaEff;
						},
					})
					.set("targets", targets)
					.set("drawEff", get.effect(player, { name: "draw" }, player, player) * 1.5)
					.set("sha", get.autoViewAs({ name: "sha", isCard: true }, []))
					.set("to", trigger.player === player)
					.forResult();
			}
		},
		async content(event, trigger, player) {
			await player.draw({ num: 2 });
			const [target] = event.targets,
				storage = player.getStorage("jlsg_yaozhan_used", { to: 0, from: 0 }),
				sha = get.autoViewAs({ name: "sha", isCard: true }, []);
			let next;
			if (trigger.player === player) {
				if (target.isIn() && target.canUse(sha, player, false, false)) {
					next = target.useCard({ card: sha, cards: [], targets: [player], addCount: false, noai: true });
				}
				storage.to++;
			} else {
				if (target.isIn() && player.canUse(sha, target, false, false)) {
					next = player.useCard({ card: sha, cards: [], targets: [target], addCount: false });
				}
				storage.from++;
			}
			player.setStorage("jlsg_yaozhan_used", storage, true);
			player.addTempSkill("jlsg_yaozhan_used");
			if (next instanceof lib.element.GameEvent) {
				await next;
			}
		},
		ai: {
			maixie_defend: true,
			skillTagFilter(player, tag, arg) {
				const { checkUpgrade } = get.info("_jlsgsr_upgrade"),
					{ from } = player.getStorage("jlsg_yaozhan_used", { from: 0 });
				const upgrade = checkUpgrade(player, "jlsg_yaozhan");
				if (from > (upgrade ? 1 : 0)) {
					return false;
				}
			},
			effect: {
				player(card, player, target) {
					if (get.name(card, player) !== "sha" || target === player || get.attitude(player, target) > 0) {
						return;
					}
					const { checkUpgrade } = get.info("_jlsgsr_upgrade"),
						{ to } = player.getStorage("jlsg_yaozhan_used", { to: 0 });
					const upgrade = checkUpgrade(player, "jlsg_yaozhan");
					if (to > (upgrade ? 1 : 0)) {
						return;
					}
					return [1, 2, 1, -2];
				},
				target(card, player, target) {
					if (get.name(card, player) !== "sha" || target === player || get.attitude(player, target) > 0) {
						return;
					}
					const { checkUpgrade } = get.info("_jlsgsr_upgrade"),
						{ from } = player.getStorage("jlsg_yaozhan_used", { from: 0 });
					const upgrade = checkUpgrade(player, "jlsg_yaozhan");
					if (from > (upgrade ? 1 : 0)) {
						return;
					}
					return [1, 2, 1, -2];
				},
			},
		},
		subSkill: {
			used: {
				charlotte: true,
				onremove: true,
			},
		},
	},
	jlsg_wenjiu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["phaseUseBegin"],
		},
		srlose: true,
		mark: true,
		marktext: "酒",
		intro: {
			content: "expansion",
		},
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		check: () => true,
		async content(event, trigger, player) {
			const { cards } = await player.draw().forResult();
			if (cards?.length > 0) {
				const card = cards[0];
				if (get.color(card, false) == "black") {
					await player.addToExpansion({
						cards: [card],
						gaintag: ["jlsg_wenjiu"],
					});
				}
			}
		},
		group: ["jlsg_wenjiu_sha", "jlsg_wenjiu_tao"],
		subSkill: {
			sha: {
				audio: "jlsg_wenjiu",
				trigger: {
					source: ["damageBegin1"],
				},
				filter(event, player) {
					return event.card?.name == "sha" && player.getExpansions("jlsg_wenjiu").length > 0;
				},
				async cost(event, trigger, player) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_wenjiu");
					const num = upgrade ? [1, Infinity] : 1;
					const str = upgrade ? "任意" : "一";
					const cards = player.getExpansions("jlsg_wenjiu");
					const { bool, links } = await player
						.chooseButton({
							selectButton: num,
							ai(button) {
								const player = get.player(),
									jlsgAi = lib.jlsg.ai,
									target = get.event().getTrigger?.()?.player;
								if (!ui.selected.buttons.length) {
									return 1;
								}
								return target && jlsgAi.aiLethal(target, ui.selected.buttons.length + 1) ? 2 : -1;
							},
							createDialog: [`当你使用【杀】造成伤害时，你可以将${str}张“酒”置入手牌，令此【杀】加等量的伤害`, [cards, "card"]],
						})
						.forResult();
					event.result = {
						bool: bool,
						cost_data: {
							cards: links,
						},
					};
				},
				async content(event, trigger, player) {
					const { cards } = event.cost_data;
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_wenjiu");
					if (upgrade) {
						await player.gain({ cards: cards, animate: "gain2" });
					} else {
						await player.lose(cards);
					}
					trigger.num += cards.length;
				},
			},
			tao: {
				audio: "jlsg_wenjiu",
				trigger: {
					player: ["dyingBegin"],
				},
				filter(event, player) {
					return player.getExpansions("jlsg_wenjiu").length > 0;
				},
				async cost(event, trigger, player) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_wenjiu");
					const num = upgrade ? [1, Infinity] : 1;
					const str = upgrade ? "任意" : "一";
					const cards = player.getExpansions("jlsg_wenjiu");
					const { bool, links } = await player
						.chooseButton({
							selectButton: num,
							createDialog: [`当你进入濒死状态时，你可以将${str}张“酒”置入手牌，回复等量的体力`, [cards, "card"]],
							ai(button) {
								if (ui.selected.buttons.length + get.player().hp <= 0) {
									return 2;
								}
								return -1;
							},
						})
						.forResult();
					event.result = {
						bool: bool,
						cost_data: {
							cards: links,
						},
					};
				},
				async content(event, trigger, player) {
					const { cards } = event.cost_data;
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_wenjiu");
					if (upgrade) {
						await player.gain({ cards: cards, animate: "gain2" });
					} else {
						await player.lose(cards);
					}
					await player.recover(cards.length);
				},
			},
		},
	},
	jlsg_shuixi: {
		audio: "ext:极略/audio/skill:1",
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		trigger: {
			global: ["phaseZhunbeiBegin"],
		},
		srlose: true,
		filter(event, player) {
			return player.countCards("h") > 0;
		},
		async cost(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.skill);
			const str = upgrade ? "你可以展示一张手牌并选择一名其他角色，除非该角色弃置张相同花色的手牌，否则你令其失去1点体力" : "你可以展示一张手牌并选择一名其他角色，除非该角色弃置一张相同花色的手牌，否则你令其失去1点体力";
			event.result = await player
				.chooseCardTarget({
					prompt: str,
					filterTarget: lib.filter.notMe,
					ai1(card) {
						return lib.jlsg.ai.aiSpendCardScore(card, get.player());
					},
					ai2(target) {
						const jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiTargetScore(get.player(), target, "attack") + jlsgAi.aiCardsValue(target.getCards("h"), get.player()) * 0.1 + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			const { cards, targets } = event;
			await player.showCards(cards);
			const card = cards[0];
			const suit = get.suit(card, player);
			const target = targets[0];
			const num = upgrade ? 2 : 1;
			const str = upgrade ? `弃置两张${get.translation(suit)}的手牌，否则失去1点体力且一个技能于本回合内无效` : `弃置一张${get.translation(suit)}的手牌，否则失去1点体力`;
			const result = await target
				.chooseToDiscard(str, "h", num, (card, player, target) => {
					const suit = get.event().jlsg_shuixi_suit;
					return get.suit(card, player) == suit && lib.filter.cardDiscardable(card, player);
				})
				.set("ai", card => 10)
				.set("jlsg_shuixi_suit", suit)
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				await target.loseHp();
				if (!upgrade) {
					return;
				}
				const skills = target.getSkills(null, false, false).filter(skill => {
					const info = get.info(skill);
					return info && !info.persevereSkill && !info.charlotte && get.skillInfoTranslation(skill).length > 0;
				});
				if (skills.length > 0) {
					const { links } = await player
						.chooseButton({
							createDialog: ["选择一个技能于本回合内无效", [skills, "skill"]],
						})
						.set("target", target)
						.set("ai", ({ link }) => lib.jlsg.ai.aiSkillValue(link, get.event().target))
						.forResult();
					if (links?.length > 0) {
						target.setStorage("jlsg_shuixi_disable", links, true);
						target.addTempSkill("jlsg_shuixi_disable");
					}
				}
			}
		},
		subSkill: {
			disable: {
				onremove(player, skill) {
					player.setStorage("jlsg_shuixi_disable", [], true);
					player.enableSkill(skill);
				},
				init(player, skill) {
					player.disableSkill(skill, player.getStorage("jlsg_shuixi_disable"));
				},
				mark: true,
				marktext: "袭",
				intro: {
					content(storage) {
						return `无效技能: ${get.translation(storage[0])}`;
					},
				},
			},
		},
	},
	jlsg_sanfen: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return ui.cardPile.childNodes.length > 1;
		},
		direct: true,
		chooseButton: {
			dialog(event, player) {
				let dialog = ui.create.dialog("牌堆顶两张牌为", "hidden"),
					cards = Array.from(ui.cardPile.childNodes).slice(0, 2);
				dialog.add(cards);
				return dialog;
			},
			check(button) {
				return 2;
			},
			backup(links) {
				const backup = get.copy(get.info("jlsg_sanfen_backup"));
				backup.cards = links;
				return backup;
			},
			prompt(links) {
				return get.prompt2("jlsg_sanfen");
			},
		},
		group: ["jlsg_sanfen_effect"],
		subSkill: {
			backup: {
				audio: "jlsg_guanxing",
				filterCard: () => false,
				filterTarget: () => false,
				selectCard: -1,
				selectTarget: -1,
				async content(event, trigger, player) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_sanfen");
					while (true) {
						let bool,
							cards = Array.from(ui.cardPile.childNodes).slice(0, 2);
						if (cards.length < 2) {
							await game.washCard();
							continue;
						}
						await player.showCards(cards);
						if (cards.length < 2) {
							continue;
						}
						if (game.countPlayer(curr => curr.isIn()) >= 2) {
							let num1 = get.number(cards[0], false),
								num2 = get.number(cards[1], false);
							let boolx = num1 > num2;
							if (num1 == num2) {
								boolx = "nowin";
							}
							let targetprompt = cards.map(card => get.translation(card));
							let result = await player
								.chooseTarget()
								.set("targetprompt", targetprompt)
								.set("selectTarget", 2)
								.set("multitarget", true)
								.set("sanfenCompare", boolx)
								.set("ai", target => {
									const player = get.player(),
										event = get.event(),
										jlsgAi = lib.jlsg.ai,
										bool = event.sanfenCompare;
									if (bool == "nowin") {
										return jlsgAi.aiTargetScore(player, target, "support") / 3;
									}
									const score = jlsgAi.aiTargetScore(player, target, "attack") / 3;
									if (!ui.selected.targets.length) {
										return bool ? score : -score;
									}
									const first = ui.selected.targets[0],
										sha = get.autoViewAs({ name: "sha", isCard: true, storage: { jlsg_sanfen: true } });
									const duel = first.canUse(sha, target, false, false) ? jlsgAi.aiOffenseScore(first, target, 1) : jlsgAi.aiOffenseScore(target, first, 1);
									return (bool ? -score : score) + duel * 0.2;
								})
								.forResult();
							bool = result.bool;
							if (result.bool) {
								let targets = result.targets;
								await game.doAsyncInOrder(
									targets,
									async (target, i) => {
										await target.gain(cards[i], "gain2");
									},
									() => 0
								);
								let card = get.autoViewAs({
									name: "sha",
									isCard: true,
									storage: {
										jlsg_sanfen: true,
									},
								});
								if (boolx != "nowin" && boolx && targets[0].canUse(card, targets[1], false, false)) {
									await targets[0].useCard(card, targets[1], false);
								} else if (boolx != "nowin" && targets[1].canUse(card, targets[0], false, false)) {
									await targets[1].useCard(card, targets[0], false);
								}
								let cardx = get.autoViewAs({
									name: "sha",
									isCard: true,
									storage: {
										jlsg_sanfen: true,
									},
								});
								let resultx = await player
									.chooseTarget()
									.set("filterTarget", (card, player, target) => {
										player = get.player();
										let event = get.event();
										return player.canUse(event.sanfenCard, target, false, false) && event.sanfenTargets.includes(target);
									})
									.set("selectTarget", [1, 2])
									.set("sanfenCard", cardx)
									.set("sanfenTargets", targets)
									.set("ai", target => {
										const player = get.player(),
											jlsgAi = lib.jlsg.ai;
										return jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
									})
									.forResult();
								if (resultx.bool) {
									await player.useCard(cardx, resultx.targets, false);
								}
							}
						}
						if (!bool || !cards.some(card => card.name == "sha") || !upgrade) {
							break;
						}
					}
				},
			},
			effect: {
				audio: "jlsg_sanfen",
				trigger: {
					global: ["damageAfter"],
				},
				forced: true,
				filter(event, player) {
					return event.getParent()?.card?.storage?.jlsg_sanfen && event.player.countCards("hej");
				},
				async content(event, trigger, player) {
					await player.gainPlayerCard(trigger.player, "hej");
				},
			},
		},
		ai: {
			order: 8,
			result: {
				player: 10,
			},
			expose: 0.4,
			threaten: 3,
		},
	},
	jlsg_guanxing: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: ["phaseUse"],
		usable: 1,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		marktext: "星",
		intro: {
			name: "星",
			content: "expansion",
		},
		filter(event, player) {
			return player.countExpansions("jlsg_qixing");
		},
		chooseButton: {
			dialog(event, player) {
				let dialog = ui.create.dialog("选择一张星获得", "hidden");
				let cards = player.getExpansions("jlsg_qixing");
				dialog.add(cards);
				return dialog;
			},
			check(button) {
				const player = get.player(),
					jlsgAi = lib.jlsg.ai;
				if (player.countCards("h") < 2 || player.hasUseTarget(button.link)) {
					return 5 + jlsgAi.aiCardsValue([button.link], player) * 0.15;
				}
				return jlsgAi.aiCardsValue([button.link], player) * 0.1 - (jlsgAi.aiNeedDefend(player) ? 1 : 0);
			},
			select: [0, Infinity],
			backup(links) {
				const backup = get.copy(get.info("jlsg_guanxing_backup"));
				backup.cards = links;
				return backup;
			},
			prompt(links) {
				return get.prompt2("jlsg_guanxing");
			},
		},
		group: ["jlsg_guanxing_effect", "jlsg_guanxing_use"],
		subSkill: {
			backup: {
				audio: "jlsg_guanxing",
				filterCard: () => false,
				filterTarget: () => false,
				selectCard: -1,
				selectTarget: -1,
				async content(event, trigger, player) {
					const { cards } = get.info(event.name);
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_guanxing");
					let next1 = player.gain(cards, "gain2"),
						next2 = player.draw(cards.length);
					if (upgrade) {
						next1.gaintag.add("jlsg_guanxing_use");
						next2.gaintag.add("jlsg_guanxing_use");
					}
					await next1;
					await next2;
				},
			},
			effect: {
				audio: "jlsg_guanxing",
				trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
				frequent: true,
				async content(event, trigger, player) {
					await player.chooseToGuanxing(5);
					let card = get.cardPile2(true, "bottom");
					if (!card) {
						game.log("牌堆底没有牌");
						return;
					}
					let result = await player.chooseBool("是否将牌堆底牌置于武将牌上称为“星”").forResult();
					if (result.bool) {
						let next = player.addToExpansion(card, "gain2");
						next.gaintag.add("jlsg_qixing");
						await next;
					}
				},
			},
			use: {
				mod: {
					cardUsable(card, player) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_guanxing_use"))) {
							return Infinity;
						}
					},
				},
			},
		},
		ai: {
			order: 8,
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai,
						cards = player.getCards("jlsg_guanxing");
					if (player.countCards("h") < 2 || cards.some(card => player.hasUseTarget(card))) {
						return 5 + jlsgAi.aiCardsValue(cards, player) * 0.1;
					}
					return jlsgAi.aiCardsValue(cards, player) * 0.1 - (jlsgAi.aiNeedDefend(player) ? 2 : 0);
				},
			},
			expose: 0.4,
			threaten: 3,
		},
	},
	jlsg_weiwo: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mark: true,
		intro: {
			content(storage, player) {
				let bool = player.getStorage("jlsg_weiwo", false) ? player.countCards("h") : !player.countCards("h");
				let str = "";
				if (!bool) {
					str += "防止属性伤害";
				} else {
					str += "防止非属性伤害";
				}
				return str;
			},
		},
		forced: true,
		trigger: { player: ["damageBegin4"] },
		filter(event, player) {
			let bool = player.getStorage("jlsg_weiwo", false) ? player.countCards("h") : !player.countCards("h");
			if (event.hasNature() && !bool) {
				return true;
			}
			if (!event.hasNature() && bool) {
				return true;
			}
			return false;
		},

		async content(event, trigger, player) {
			trigger.cancel();
		},
		group: ["jlsg_weiwo_change"],
		subSkill: {
			change: {
				audio: "jlsg_weiwo",
				trigger: { global: ["phaseJieshuBegin"] },
				filter(event, player) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, "jlsg_weiwo");
					return upgrade && !player.hasHistory("damage", evt => evt.num > 0);
				},
				prompt: "是否交换【帷幄】中的“若你有手牌”和“若你没有手牌”",
				check(event, player) {
					const jlsgAi = lib.jlsg.ai,
						hasHand = player.countCards("h") > 0,
						storage = player.getStorage("jlsg_weiwo", false),
						preventsNature = storage ? !hasHand : hasHand;
					return jlsgAi.aiSupportScore(player, player, "draw", 1) > 0 && (jlsgAi.aiNeedDefend(player) ? !preventsNature : !hasHand || !preventsNature);
				},
				async content(event, trigger, player) {
					await player.draw();
					player.setStorage("jlsg_weiwo", !player.getStorage("jlsg_weiwo", false), true);
				},
			},
		},
		ai: {
			nofire: true,
			nothunder: true,
			skillTagFilter(player, tag, arg) {
				let bool = player.storage.jlsg_weiwo ? player.countCards("h") : !player.countCards("h");
				if (tag == "nofire") {
					return bool;
				} else if (tag == "nothunder") {
					return bool;
				}
			},
			effect: {
				target(card, player, target, current) {
					let bool = player.getStorage("jlsg_weiwo", false) ? player.countCards("h") : !player.countCards("h");
					if (get.tag(card, "natureDamage") && !bool) {
						return 0;
					} else if (card.name == "tiesuo" && !bool) {
						return [0, 0];
					} else if (!get.tag(card, "natureDamage") && bool && get.type2(card, player) != "equip") {
						return [0, 0];
					}
				},
			},
		},
	},
	jlsg_shouji: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.countDiscardableCards(player, "he");
		},
		complexSelect: true,
		position: "he",
		filterCard: lib.filter.cardDiscardable,
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		getCardName(card) {
			switch (get.suit(card)) {
				case "heart":
					return "shunshou";
				case "diamond":
					return "huogong";
				case "club":
					return "jiedao";
				case "spade":
					return "juedou";
				default:
					return null;
			}
		},
		targetprompt: ["发起者", "承受者", "出杀目标"],
		selectTarget() {
			let num = get.info("jlsg_shouji").getCardName(ui.selected.cards[0]) == "jiedao" ? 3 : 2;
			return get.select(num);
		},
		filterTarget(card, player, target) {
			let cardName = get.info("jlsg_shouji").getCardName(card);
			if (!ui.selected.targets.length) {
				return target.hasUseTarget(get.autoViewAs({ name: cardName, isCard: true }, []), false);
			} else if (ui.selected.targets.length == 1) {
				const user = ui.selected.targets[0];
				if (!user.canUse(cardName, target, false)) {
					return false;
				}
				if (cardName == "jiedao") {
					return target.getVEquips(1).length;
				}
			} else if (ui.selected.targets.length == 2) {
				const user = ui.selected.targets[1];
				// 【借刀杀人】要求出杀目标在借刀使用者攻击范围内，不能无视距离
				return user.canUse("sha", target);
			}
			return true;
		},
		multitarget: true,
		async content(event, trigger, player) {
			const {
				targets: [target1, target2, target3],
				cards: [card],
			} = event;
			const name = get.info(event.name).getCardName(card);
			const cardx = get.autoViewAs({ name, isCard: true }, []);
			if (name != "jiedao") {
				await target1.useCard(cardx, [target2], "noai");
			} else {
				await target1.useCard(cardx, [target2], "noai").set("addedTargets", [target3]);
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 3;
			},
			fireattack: true,
			result: {
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					if (!ui.selected.targets.length) {
						return jlsgAi.aiAttitude(player, target) < 0 ? 3 : -3;
					}
					const card = ui.selected.cards[0],
						name = get.info("jlsg_shouji").getCardName(card);
					if (name == "jiedao") {
						return -1.5;
					}
					const initiator = ui.selected.targets[0];
					return -(1 + Math.max(0, jlsgAi.aiOffenseScore(initiator, target, 1)) * 0.3);
				},
			},
		},
	},
	jlsg_hemou: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			return event.player != player && player.countCards("h") > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard(`###${get.prompt("jlsg_hemou", trigger.player)}###令其本回合可以将一张手牌牌按如下规则使用(限一次)<br>黑桃：决斗<br>梅花：借刀杀人<br>红桃：顺手牵羊<br>方片：火攻`)
				.set("filterCard", (card, player, event) => lib.filter.canBeGained(card, get.event().getTrigger().player, player, event))
				.set("ai", card => {
					const player = get.player(),
						target = get.event().targetx,
						jlsgAi = lib.jlsg.ai;
					if (jlsgAi.aiAttitude(player, target) <= 0 || target.hasJudge("lebu") || !player.countCards("h")) {
						return 0;
					}
					const suit = get.suit(card),
						bonus = { heart: 2, diamond: 1, club: 0.5, spade: 1.5 }[suit] || 0;
					return jlsgAi.aiSpendCardScore(card, player) - 2 + bonus;
				})
				.set("targetx", trigger.player)
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			await trigger.player.gain(event.cards, player, "giveAuto");
			const suit = get.suit(event.cards[0]);
			if (!lib.suit.includes(suit)) {
				return;
			}
			trigger.player.addTempSkill(`jlsg_hemou_${suit}`, { player: "phaseUseAfter" });
		},
		ai: {
			expose: 0.1,
		},
		subSkill: {
			heart: {
				mark: true,
				marktext: "♥︎",
				intro: {
					name: "合谋·顺手",
					content: "本回合内限一次，可将一张♥︎牌当顺手牵羊使用.",
				},
				enable: "phaseUse",
				usable: 1,
				viewAs: { name: "shunshou" },
				viewAsFilter(player) {
					if (!player.countCards("hs", { suit: "heart" })) {
						return false;
					}
				},
				prompt: "将一张♥︎手牌当顺手牵羊使用",
				position: "hs",
				filterCard(card, player) {
					return get.suit(card) == "heart";
				},
				check(card) {
					return lib.jlsg.ai.aiSpendCardScore(card, get.player());
				},
			},
			diamond: {
				mark: true,
				marktext: "♦︎",
				intro: {
					name: "合谋·火攻",
					content: "本回合内限一次，可将一张♦︎牌当火攻使用.",
				},
				enable: "chooseToUse",
				usable: 1,
				viewAs: { name: "huogong", nature: "fire" },
				viewAsFilter(player) {
					if (!player.countCards("hs", { suit: "diamond" })) {
						return false;
					}
				},
				prompt: "将一张♦︎手牌当火攻使用",
				position: "hs",
				filterCard(card, player) {
					return get.suit(card) == "diamond";
				},
				check(card) {
					const player = _status.currentPhase,
						jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiSpendCardScore(card, player) + (player.countCards("h") > player.hp ? 2 : 0);
				},
				ai: {
					fireattack: true,
				},
			},
			club: {
				mark: true,
				marktext: "♣︎",
				intro: {
					name: "合谋·借刀",
					content: "本回合内限一次，可将一张♣︎牌当借刀杀人使用.",
				},
				enable: "phaseUse",
				usable: 1,
				viewAs: { name: "jiedao" },
				viewAsFilter(player) {
					if (!player.countCards("hs", { suit: "club" })) {
						return false;
					}
				},
				prompt: "将一张♣︎手牌当借刀杀人使用",
				position: "hs",
				filterCard(card, player) {
					return get.suit(card) == "club";
				},
				check(card) {
					return lib.jlsg.ai.aiSpendCardScore(card, get.player());
				},
			},
			spade: {
				mark: true,
				marktext: "♠︎",
				intro: {
					name: "合谋·决斗",
					content: "回合限一次，可将一张♠︎牌当决斗使用.",
				},
				enable: "phaseUse",
				usable: 1,
				viewAs: { name: "juedou" },
				viewAsFilter(player) {
					if (!player.countCards("hs", { suit: "spade" })) {
						return false;
					}
				},
				prompt: "将一张♠︎手牌当决斗使用",
				position: "hs",
				filterCard(card, player) {
					return get.suit(card) == "spade";
				},
				check(card) {
					return lib.jlsg.ai.aiSpendCardScore(card, get.player());
				},
				ai: {
					order: 5,
				},
			},
		},
	},
	jlsg_qicai: {
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			let evt = event.getl?.(player);
			return evt?.hs?.length;
		},
		frequent: true,
		async content(event, trigger, player) {
			const result = await player
				.judge(function (card) {
					if (get.color(card) == "red") {
						return 2;
					}
					return -2;
				})
				.set("judge2", result => result.bool)
				.forResult();
			if (result?.bool) {
				await player.draw();
			}
		},
		ai: {
			threaten: 4,
			order: 15,
			result: {
				player: 1,
			},
			effect: {
				target(card) {
					if (card.name == "guohe" || card.name == "liuxinghuoyu") {
						return 0.3;
					}
				},
			},
		},
	},
	jlsg_rende: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		trigger: { global: "phaseJieshuBegin" },
		filter(event, player) {
			return event.player.isAlive();
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiAttitude(player, event.player) > 0 && (jlsgAi.aiSupportScore(player, event.player, "draw", 2) > 0 || jlsgAi.aiNeedDefend(player));
		},
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			let num = upgrade ? 3 : 2;
			await player.draw(num);
			let result = await player
				.chooseCard("交给" + get.translation(trigger.player) + get.cnNumber(num) + "张牌", "he", [num, num], true)
				.set("filterCard", (card, player, event) => lib.filter.canBeGained(card, get.event().source, player, event))
				.set("ai", card => {
					const player = get.player(),
						source = get.event().source,
						jlsgAi = lib.jlsg.ai;
					if (source.hasSkillTag("nogain")) {
						return source.getUseValue(card, false, false) - get.value(card) - 1;
					}
					if (jlsgAi.aiAttitude(player, source) > 1) {
						return source.getUseValue(card, false, false) + (source.isWounded() && card.name == "tao" ? 4 : 0);
					}
					return source.getUseValue(card, false, false) - get.value(card) * 0.8;
				})
				.set("source", trigger.player)
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				return;
			}
			if (trigger.player != player) {
				await player.give(result.cards, trigger.player);
			}
			if (upgrade) {
				trigger.player.addGaintag(result.cards, "jlsg_rende");
				trigger.player.addTempSkill("jlsg_rende_effect", { player: "phaseUseEnd" });
			}
			await game.delay();
			const phase = trigger.getParent("phase", true);
			if (phase) {
				phase.phaseList.splice(phase.num + 1, 0, `phaseUse|${event.name}`);
			} else {
				await trigger.player.phaseUse();
			}
		},
		ai: {
			expose: 0.2,
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove(player) {
					player.removeGaintag("jlsg_rende");
				},
				mod: {
					cardUsable(card, player, num) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_rende"))) {
							return Infinity;
						}
					},
					targetInRange(card, player, target, now) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_rende"))) {
							return true;
						}
					},
				},
			},
		},
	},
	jlsg_chouxi: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return game.hasPlayer(current => current != player && !player.hasStorage("jlsg_chouxi", current));
		},
		filterTarget(card, player, target) {
			return player != target && !player.hasStorage("jlsg_chouxi", target) && target.countCards("h");
		},
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			const target = event.targets[0];
			if (!player.getStorage("jlsg_chouxi")?.length) {
				player.when({ player: "phaseUseEnd" }).then(async (event, trigger, player) => player.setStorage("jlsg_chouxi", [], true));
			}
			player.markAuto("jlsg_chouxi", [target]);
			let num = upgrade ? 3 : 2;
			let result = await player.gainPlayerCard(target, [1, num], false).forResult();
			if (!result?.bool || !result?.cards?.length) {
				return;
			}
			num = result.cards.length;
			let type = result.cards.map(card => get.type2(card)).unique();
			let next = await player
				.chooseCard("交给" + get.translation(target) + get.cnNumber(num) + "张牌", "he", [num, num], true)
				.set("filterCard", (card, player, event) => lib.filter.canBeGained(card, get.event().source, player, event))
				.set("ai", card => {
					const player = get.player(),
						source = get.event().source,
						jlsgAi = lib.jlsg.ai;
					if (player == source) {
						return jlsgAi.aiSpendCardScore(card, player) - 2;
					}
					if (jlsgAi.aiAttitude(player, source) > 1) {
						if (source.countUsed("sha") > 0 && ["sha", "jiu"].includes(card.name)) {
							return 6.5 - get.value(card);
						}
						return source.getUseValue(card);
					}
					return jlsgAi.aiSpendCardScore(card, player) - 2;
				})
				.set("source", target)
				.forResult();
			if (!next?.bool || !next.cards?.length) {
				return;
			}
			if (player != target) {
				await player.give(next.cards, target);
			} else {
				await game.delay();
			}
			let type2 = next.cards.map(card => get.type2(card)).unique();
			if (type.length == type2.length) {
				return;
			}
			num = Math.abs(type.length - type2.length);
			let next2 = await player
				.chooseBool("是否对" + get.translation(target) + "造成" + get.cnNumber(num) + "点伤害？")
				.set("ai", (event, player) => {
					const jlsgAi = lib.jlsg.ai,
						target = event.targets[0];
					return jlsgAi.aiOffenseScore(player, target, event.num || 1) + (jlsgAi.aiLethal(target, event.num || 1) ? 3 : 0) > 0;
				})
				.forResult();
			if (next2?.bool) {
				await target.damage(num, player);
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 1;
			},
			result: {
				player(player) {
					return 0.5 + (lib.jlsg.ai.aiNeedDefend(player) ? -1 : 0);
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return -(1 + jlsgAi.aiCardsValue(target.getCards("h"), player) * 0.1 + jlsgAi.aiTargetScore(player, target, "attack") * 0.2);
				},
			},
		},
	},
	jlsg_yongbing: {
		unique: true,
		audio: "ext:极略/audio/skill:1",
		zhuSkill: true,
		global: "jlsg_yongbing2",
	},
	jlsg_yongbing2: {
		sub: true,
		sourceSkill: "jlsg_yongbing",
		trigger: { source: "damageEnd" },
		getIndex(event, player) {
			return game.filterPlayer(current => {
				return current.hasZhuSkill("jlsg_yongbing", player);
			});
		},
		filter(event, player, triggername, target) {
			if (player.group != "shu") {
				return false;
			} else if (event.card?.name != "sha") {
				return false;
			} else if (!event.source?.isIn() || event.source == target) {
				return false;
			}
			return target?.isIn();
		},
		check(event, player, triggername, target) {
			return lib.jlsg.ai.aiAidScore(player, target, "draw", 1) > 0;
		},
		prompt(event, player, triggername, target) {
			return get.prompt("jlsg_yongbing", target);
		},
		logTarget(event, player, triggername, target) {
			return target;
		},
		async content(event, trigger, player) {
			await event.targets[0].draw(1);
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_zhaoxiang: {
		srlose: true,
		audio: "ext:极略/audio/skill:1",
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		trigger: { global: "useCardToPlayer" },
		filter(event, player) {
			if (event.card.name != "sha") {
				return false;
			} else if (event.player == player) {
				return false;
			}
			return event.player.countGainableCards(player, "h");
		},
		async cost(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.skill);
			const storage = player.getStorage(
				event.skill,
				Array.from({ length: upgrade ? 4 : 3 }, () => true)
			);
			event.result = await player
				.gainPlayerCard(`###${get.prompt("jlsg_zhaoxiang", trigger.player)}###${get.skillInfoTranslation("jlsg_zhaoxiang", player)}`, trigger.player, "h")
				.set("ai", button => {
					const evt = get.event();
					return evt.check ? lib.jlsg.ai.aiCardWeight(button.link, evt.target, get.player()) : 0;
				})
				.set(
					"check",
					(function () {
						const gainEff = get.effect(trigger.player, { name: "shunshou_copy2" }, player, player),
							resultList = get.info("jlsg_zhaoxiang").getCheck(trigger, player, upgrade);
						return resultList.some((v, i) => storage[i] && v + gainEff > 0);
					})()
				)
				.set("logSkill", ["jlsg_zhaoxiang", trigger.player])
				.set("chooseonly", true)
				.forResult();
		},
		logTarget: "player",
		popup: false,
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name),
				{
					cards,
					targets: [target],
				} = event;
			await player.gain(cards, target);
			const choiceList = ["令此【杀】不能被响应", "令此【杀】无效", "将此【杀】的目标改为你"],
				list = [];
			if (upgrade) {
				choiceList.push("令目标角色于此【杀】结算后回复1点体力");
			}
			const storage = player.getStorage(
					event.name,
					Array.from({ length: upgrade ? 4 : 3 }, () => true)
				),
				map = ["选项一", "选项二", "选项三", "选项四"];
			for (let i in storage) {
				if (!storage[i]) {
					choiceList[i] = '<span style="opacity:0.5">' + choiceList[i] + "</span>";
				} else {
					list.add(map[i]);
				}
			}
			const result = await player
				.chooseControl(list)
				.set("prompt", "招降")
				.set("choiceList", choiceList)
				.set("ai", () => get.event().choice)
				.set(
					"choice",
					(function () {
						const resultList = get
							.info(event.name)
							.getCheck(trigger, player, upgrade)
							.map((v, i) => (storage[i] ? v : 0));
						let max = 0,
							choice;
						for (let i in storage) {
							if (storage[i] && resultList[i] >= max) {
								max = resultList[i];
								choice = i;
							}
						}
						return map[choice];
					})()
				)
				.forResult();
			const num = map.indexOf(result?.control);
			if (typeof num === "number") {
				game.log(player, "选择了", result.control);
				storage[num] = false;
				if (storage.every(i => i === false)) {
					for (let i in storage) {
						storage[i] = true;
					}
				}
				player.setStorage(event.name, storage, true);
			} else {
				await game.delayx();
			}
			if (num === 0) {
				game.log(player, "令", trigger.card, "不能被响应");
				trigger.getParent().directHit.addArray(game.players);
			} else if (num === 1) {
				game.log(player, "令", trigger.player, "使用的", trigger.card, "无效");
				trigger.getParent().all_excluded = true;
			} else if (num === 2) {
				game.log(player, "将", trigger.card, "的目标", trigger.target, "改为", player);
				trigger.getParent().targets.remove(trigger.target);
				trigger.getParent().targets.add(player);
			} else if (num === 3) {
				game.log(player, "令", trigger.player, "在此【杀】结算后回复一点体力");
				trigger.target
					.when({ global: "useCardAfter" })
					.filter(evt => evt.card == trigger.card)
					.then(async (event, trigger, player) => {
						await player.recover(1);
					});
			}
		},
		getCheck(trigger, player, upgrade = false) {
			const { card, player: source, target } = trigger,
				jlsgAi = lib.jlsg.ai,
				targets = trigger.targets.slice();
			targets.removeArray(trigger.excluded);
			const useCardToTargets = targets.reduce((sum, targetx) => sum + get.effect(targetx, card, source, player), 0),
				useCardToTarget = get.effect(target, card, source, player),
				useCardToPlayer = get.effect(player, card, source, player);
			let result = [useCardToTargets, -useCardToTargets, useCardToPlayer - useCardToTarget, useCardToTarget + get.recoverEffect(target, player, player)];
			if (jlsgAi.aiNeedDefend(player) && result[0] > 0) {
				result[0] -= 2;
			}
			if (upgrade) {
				return result;
			}
			return result.slice(0, -1);
		},
		ai: {
			expose: 0.5,
		},
	},
	jlsg_zhishi: {
		srlose: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "damageEnd" },
		filter(event, player) {
			return event.num > 0 && event.player.isIn();
		},
		prompt(event, player) {
			return get.prompt("jlsg_zhishi", event.player);
		},
		prompt2(event, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_zhishi");
			let num = upgrade ? "三" : "两";
			return `令其从随机${num}个能在此时机发动的技能中选择一个并发动`;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiAttitude(player, event.player) > 0 && (jlsgAi.aiAidScore(player, event.player, "recover") > 0 || jlsgAi.aiNeedDefend(player));
		},
		logTarget: "player",
		async content(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			const allList = lib.jlsg.characterList.slice(0);
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				allList.removeArray(get.nameList(current));
			}
			const skills = [],
				max = upgrade ? 2 : 1;
			allList.randomSort();
			for (const name of allList) {
				if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1) {
					continue;
				}
				const skills2 = get.character(name).skills || [];
				searchSkill: for (const skill of skills2) {
					if (skills.includes(skill)) {
						continue;
					}
					const list = [skill];
					game.expandSkills(list);
					for (const skill2 of list) {
						const info = lib.skill[skill2];
						if (get.is.zhuanhuanji(skill2, trigger.player)) {
							continue;
						}
						if (!info || !info.trigger || !info.trigger.player || info.silent || info.limited || info.juexingji || info.hiddenSkill || info.dutySkill || (info.zhuSkill && !trigger.player.isZhu2())) {
							continue;
						}
						if (info.trigger.player == "damageEnd" || (Array.isArray(info.trigger.player) && info.trigger.player.includes("damageEnd"))) {
							if (info.ai?.combo) {
								const combo = Array.isArray(info.ai.combo) ? info.ai.combo : [info.ai.combo];
								if (combo.every(skillx => trigger.player.hasSkill(skillx, null, false, false))) {
									continue;
								}
							}
							if (info.ai?.notemp || info.ai?.neg) {
								continue;
							} else if (info.init) {
								continue;
							}
							if (info.filter) {
								let indexedData;
								if (typeof info.getIndex === "function") {
									indexedData = info.getIndex(trigger, trigger.player, "damageEnd");
									if (Array.isArray(indexedData)) {
										if (
											!indexedData.some(target => {
												try {
													const bool = info.filter(trigger, trigger.player, "damageEnd", target);
													if (bool) {
														return true;
													}
													return false;
												} catch (e) {
													return false;
												}
											})
										) {
											continue;
										}
									} else if (typeof indexedData === "number" && indexedData > 0) {
										try {
											const bool = info.filter(trigger, trigger.player, "damageEnd", true);
											if (!bool) {
												continue;
											}
										} catch (e) {
											continue;
										}
									}
								} else {
									try {
										const bool = info.filter(trigger, trigger.player, "damageEnd", true);
										if (!bool) {
											continue;
										}
									} catch (e) {
										continue;
									}
								}
							}
							skills.add(skill);
							if (skills.length > max) {
								break searchSkill;
							}
						}
					}
				}
				if (skills.length > max) {
					break;
				}
			}
			if (!skills.length) {
				return;
			}
			const buttons = skills.map(i => [i, '<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【' + get.translation(i) + "】</div><div>" + lib.translate[i + "_info"] + "</div></div>"]);
			const result = await trigger.player
				.chooseButton(true, ["选择要发动的技能", [buttons, "textbutton"]])
				.set("ai", button => lib.jlsg.ai.aiSkillValue(button.link, get.event().player))
				.forResult();
			if (!result?.bool) {
				return;
			}
			const skill = result.links[0];
			game.log(trigger.player, `选择了【${get.translation(skill)}】`);
			trigger.player.addTempSkill(skill, { player: "damageAfter" });
			const arrange = event.getParent("arrangeTrigger", true);
			if (arrange) {
				const { doingList, doing } = arrange;
				const num1 = doingList.indexOf(doing),
					num2 = doingList.findIndex(i => i.player == trigger.player);
				//若目标角色在arrangeTrigger中顺序已过，则手动createTrigger
				if (num1 > num2) {
					const skills2 = game.expandSkills([skill]),
						toadds = [];
					for (let skill2 of skills2) {
						const info = lib.skill[skill2];
						if (typeof info.getIndex === "function") {
							const indexedResult = info.getIndex(trigger, trigger.player, "damageEnd");
							if (Array.isArray(indexedResult)) {
								indexedResult.forEach(indexedData => {
									toadds.push({ indexedData, skill2 });
								});
							} else if (typeof indexedResult === "number" && indexedResult > 0) {
								for (let i = 0; i < indexedResult; i++) {
									toadds.push({ indexedData: true, skill2 });
								}
							}
						} else {
							toadds.push({ indexedData: true, skill2 });
						}
					}
					for (let i of toadds) {
						const { indexedData, skill2 } = i;
						if (lib.filter.filterTrigger(trigger, trigger.player, "damageEnd", skill2, indexedData)) {
							await game.createTrigger("damageEnd", skill2, trigger.player, trigger, indexedData);
						}
					}
				}
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
		},
	},
	jlsg_jianxiong: {
		unique: true,
		audio: "ext:极略/audio/skill:1",
		global: "jlsg_jianxiong2",
		zhuSkill: true,
	},
	jlsg_jianxiong2: {
		sub: true,
		sourceSkill: "jlsg_jianxiong",
		trigger: { player: "damageEnd" },
		getIndex(event, player) {
			return game.filterPlayer(current => {
				return current.hasZhuSkill("jlsg_jianxiong", player);
			});
		},
		filter(event, player, triggername, target) {
			if (player.group != "wei") {
				return false;
			} else if (event.source == target || player == target || !target?.isIn()) {
				return false;
			} else if (!event.cards?.filterInD("od")?.length) {
				return false;
			}
			return player.countDiscardableCards(player, "h");
		},
		async cost(event, trigger, player) {
			const target = event.indexedData;
			event.result = await player
				.chooseToDiscard(`###${get.prompt("jlsg_jianxiong", target)}###弃置一张手牌，然后令${get.translation(target)}获得${get.translation(trigger.card)}`)
				.set("ai", card => {
					const player = get.player(),
						target = get.event().getParent().indexedData,
						jlsgAi = lib.jlsg.ai;
					if (jlsgAi.aiAttitude(player, target) > 0) {
						return jlsgAi.aiSpendCardScore(card, player) - 2 + jlsgAi.aiCardsValue(get.event().getTrigger().cards?.filterInD("od") || [], target) * 0.1;
					}
					return 0;
				})
				.set("chooseonly", true)
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [target];
			}
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			await event.targets[0].gain(trigger.cards.filterInD("od"), "gain2");
		},
		ai: {
			expose: 0.1,
		},
	},
	jlsg_zhonghou: {
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		usable(skill, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, skill);
			if (!upgrade) {
				return 1;
			}
			return 2;
		},
		trigger: {
			global: "useCardToPlayered",
		},
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			if (!["basic", "trick"].includes(get.type(event.card, null, event.player))) {
				return false;
			}

			return !event.targets.includes(event.player);
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				gain = jlsgAi.aiCardsValue(event.cards?.filterInD("od") || [], player) * 0.2;
			return event.targets.reduce((sum, target) => sum + get.effect(target, event.card, event.player, player), 0) <= 0 && jlsgAi.aiShouldTrigger(player, gain + 1, 0, { threshold: 0.5 });
		},
		async content(event, trigger, player) {
			trigger.targets.length = 0;
			trigger.all_excluded = true;
			if (trigger.cards?.someInD()) {
				await player.gain(trigger.cards.filterInD(), "gain2");
			}
			await player
				.chooseToUse(`是否对${get.translation(trigger.player)}使用一张【杀】？`, trigger.player, { name: "sha" })
				.set("addCount", false)
				.forResult();
		},
	},
	jlsg_ganglie: {
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:1",
		srlose: true,
		enable: "phaseUse",
		filterTarget(card, player, target) {
			return player != target;
		},
		async content(event, trigger, player) {
			let target = event.target;
			let next = target.damage();
			await next;
			if (!target.isIn()) {
				return;
			}
			let card = target.getCards("h", card => get.name(card) == "sha" && target.canUse(card, player, false, false)).randomGet();
			if (card) {
				await target.useCard(card, player);
			}
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (!player.hasHistory("sourceDamage", evt => evt == next && evt.num > 0) || !card) {
				if (upgrade) {
					await player.recover();
				}
				player.tempBanSkill("jlsg_ganglie");
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 5;
			},
			result: {
				player(player) {
					return 1 + (lib.jlsg.ai.aiNeedDefend(player) ? 1 : 0);
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return -(1 + Math.max(0, jlsgAi.aiOffenseScore(player, target, 1)) * 0.3 + (jlsgAi.aiLethal(target, 1) ? 2 : 0));
				},
			},
		},
	},
	jlsg_piaoling: {
		locked: false,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mod: {
			ignoredHandcard(card, player) {
				if (card.hasGaintag("jlsg_piaoling")) {
					return true;
				}
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && card.hasGaintag("jlsg_piaoling")) {
					return false;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseZhunbeiBegin",
		},
		logTarget: "player",
		prompt(event, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_piaoling");
			let str = `${event.player == player ? "" : "令其"}失去一点体力并获得${upgrade ? "5" : "3"}张红桃临时牌`;
			if (event.player == player) {
				str += `，你以此法获得的牌不计入手牌上限`;
			}
			return str + "。";
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				target = event.player,
				{ checkUpgrade } = get.info("_jlsgsr_upgrade"),
				num = checkUpgrade(player, "jlsg_piaoling") ? 5 : 3,
				gain = jlsgAi.aiSupportScore(player, target, "draw", num) + (target === player ? jlsgAi.aiCardsValue(player.getCards("h"), player) * 0.05 : 0),
				lose = jlsgAi.aiSupportScore(player, target, "loseHp", 1);
			if (jlsgAi.aiLethal(target, 1) && jlsgAi.aiAttitude(player, target) > 0) {
				return false;
			}
			return lose + gain * 1.5 > (jlsgAi.aiNeedDefend(player) ? 1 : 0);
		},
		async content(event, trigger, player) {
			await trigger.player.loseHp(1);
			if (!trigger.player.isIn()) {
				return;
			}
			const { createTempCard, typePBTY } = lib.jlsg;
			const list = [];
			for (const type in typePBTY) {
				if (type == "PBTY") {
					break;
				}
				const cardList = typePBTY[type];
				list.addArray(cardList.filter(([suit]) => suit == "heart"));
			}
			if (list.length) {
				const { checkUpgrade } = get.info("_jlsgsr_upgrade");
				const upgrade = checkUpgrade(player, event.name);
				let num = upgrade ? 5 : 3;
				event.cards = [];
				while (num-- > 0) {
					const [suit, number, name, nature = null] = list.randomRemove();
					const card = createTempCard(name, suit, nature, number);
					if (card) {
						event.cards.push(card);
					}
				}
				if (event.cards.length) {
					const next = trigger.player.gain({ cards: event.cards, animate: "draw", log: true });
					if (trigger.player == player) {
						next.gaintag.add(event.name);
					}
					await next;
				}
			}
		},
	},
	jlsg_miluo: {
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		intro: {
			mark(dialog, storage, player, evt, skill) {
				const map = get.info(skill).getLastMap(player, skill, evt);
				if (map.recover?.length) {
					dialog.addText(`回复体力的角色`);
					dialog.add(map.recover);
				}
				if (map.loseHp?.length) {
					dialog.addText(`失去体力的角色`);
					dialog.add(map.loseHp);
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return game.hasPlayer(current => current != player);
		},
		selectTarget: [2, 2],
		filterTarget: lib.filter.all,
		targetprompt(target) {
			const player = get.player(),
				skill = "jlsg_miluo";
			const map = get.info(skill).getLastMap(player, skill),
				reverse = { recover: "loseHp", loseHp: "recover" },
				type = ui.selected.targets?.length == 1 ? "recover" : "loseHp";
			let str = type == "recover" ? "回复" : "流失";
			if (map[reverse[type]]?.includes?.(target)) {
				str = "大" + str;
			}
			return str;
		},
		complexTarget: true,
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			const reverse = { recover: "loseHp", loseHp: "recover" },
				evt = event.getParent();
			const map = get.info(event.name).getLastMap(player, event.name, evt);
			for (const index in event.targets) {
				const target = event.targets[index];
				let type = index == 0 ? "recover" : "loseHp",
					num = 1;
				if (map[reverse[type]]?.includes(target)) {
					const { checkUpgrade } = get.info("_jlsgsr_upgrade");
					const upgrade = checkUpgrade(player, event.name);
					num = upgrade ? 3 : 2;
				}
				await target[type](num);
				if (evt) {
					evt[event.name] ??= { recover: [], loseHp: [] };
					evt[event.name][type].push(target);
				}
			}
			player.markSkill(event.name);
		},
		getLastMap(player, skill, event) {
			const history = player.getAllHistory("useSkill", evt => evt.skill == skill && evt.targets?.length && evt.event != event);
			return history.at(-1)?.event?.[skill] || { recover: [], loseHp: [] };
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support") + 15;
			},
			result: {
				player: 0,
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						map = get.info("jlsg_miluo").getLastMap(player, "jlsg_miluo"),
						att = jlsgAi.aiAttitude(player, target),
						reverse = { recover: "loseHp", loseHp: "recover" },
						type = !ui.selected.targets?.length ? "recover" : "loseHp",
						double = map[reverse[type]]?.includes?.(target),
						{ checkUpgrade } = get.info("_jlsgsr_upgrade"),
						num = double ? (checkUpgrade(player, "jlsg_miluo") ? 3 : 2) : 1;
					const eff = type == "recover" ? jlsgAi.aiAidScore(player, target, "recover", num) * 2 : jlsgAi.aiSupportScore(player, target, "loseHp", num) * 2;
					return Math.sign(att) * (eff + (double ? 1 : 0) + 0.1);
				},
			},
		},
	},
	jlsg_jueyan: {
		xiandingji: true,
		limited: true,
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "dying",
		},
		check: () => true,
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			await player.recoverTo(player.maxHp);
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			let num = upgrade ? 2 : 1;
			const result = await player
				.chooseButtonTarget({
					createDialog: [`###${get.translation(event.name)}：请选择一个数字和一名角色###令其体力、体力上限、摸牌数、手牌上限均+${num}或-${num}`, [[`-${num}`, `+${num}`], "textbutton"]],
					complexSelect: true,
					selectButton: [1, 1],
					filterButton: lib.filter.all,
					filterTarget: lib.filter.all,
					ai1(button) {
						const [_, [bool]] = get.event().resultAI;
						if (bool) {
							return button.link.startsWith("+");
						}
						return button.link.startsWith("-");
					},
					ai2(target) {
						const [current] = get.event().resultAI;
						return target == current;
					},
					forced: true,
					num,
					resultAI: (function (player) {
						const jlsgAi = lib.jlsg.ai;
						const list = game.filterPlayer().flatMap(current => {
							const att = jlsgAi.aiAttitude(player, current),
								base = 30 - current.getHp() - current.maxHp - current.getHandcardLimit() * 0.5;
							return [
								[current, [false, base - att * 2 + (att < 0 ? 6 : 0)]],
								[current, [true, base + att * 2 + (att > 0 ? 6 : 0)]],
							];
						});
						return list.reduce((a, b) => (b[1][1] > a[1][1] ? b : a));
					})(player),
				})
				.forResult();
			if (result?.bool && result.links?.length && result.targets?.length) {
				const num = Number(result.links[0]),
					[target] = result.targets;
				if (num > 0) {
					// 先提升体力上限再回复，否则满体力目标回复被旧上限钳制导致体力未同步+1
					await target.gainMaxHp(num);
					await target.recover(num);
				} else {
					await target.loseHp(-num);
					await target.loseMaxHp(-num);
				}
				let storage = target.getStorage("jlsg_jueyan_buff", 0);
				storage += num;
				target.setStorage("jlsg_jueyan_buff", storage, true);
				target.addSkill("jlsg_jueyan_buff");
				await game.delayx();
			}
		},
		subSkill: {
			buff: {
				charlotte: true,
				onremove: true,
				mod: {
					maxHandcard(player, num) {
						const storage = player.getStorage("jlsg_jueyan_buff", 0);
						return num + storage;
					},
				},
				mark: true,
				intro: {
					content(storage, player) {
						return `手牌上限、摸牌数${storage < 0 ? `` : `+`}${String(storage)}`;
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					return !event.numFixed && player.getStorage("jlsg_jueyan_buff", 0) != 0;
				},
				forced: true,
				direct: true,
				async content(event, trigger, player) {
					const storage = player.getStorage("jlsg_jueyan_buff", 0);
					trigger.num += storage;
					if (trigger.num <= 0) {
						await game.delayx();
					}
				},
			},
		},
		ai: {
			threaten(player, target) {
				if (!target.storage.jlsg_jueyan) {
					return 0.6;
				}
			},
			save: true,
			skillTagFilter(player, tag, target) {
				if (player != target || player.storage.jlsg_jueyan) {
					return false;
				}
			},
			result: {
				player(player) {
					if (player.hp <= 0) {
						return 10;
					}
					if (player.hp <= 1 && player.countCards("he") <= 1) {
						return 10;
					}
					return 0;
				},
			},
		},
	},
	jlsg_yaowu: {
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		mod: {
			aiUseful(player, card, num) {
				if (get.name(card, player) === "sha") {
					return num + 5;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		trigger: {
			global: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, "jlsg_yaowu");
			if (event?.name === "phaseZhunbei") {
				return upgrade;
			}
			const number = player.getStat("skill")["jlsg_yaowu"];
			return !number || number < player.getHp();
		},
		prompt: `耀武：是否摸一张牌并选择一名有手牌的其他角色？`,
		prompt2: `其随机将一张手牌当【决斗】对你使用，该角色不能打出【杀】响应此【决斗】，若此【决斗】为红色，其摸一张牌。`,
		filterTarget(card, player, target) {
			return target !== player && target.hasCards("h");
		},
		async cost(event, trigger, player) {
			const info = get.info(event.skill);
			event.result = await player
				.chooseTarget({
					prompt: info.prompt,
					prompt2: info.prompt2,
					filterTarget: info.filterTarget,
					ai(target) {
						const { player, drawEff, juedou } = get.event(),
							jlsgAi = lib.jlsg.ai;
						return -get.effect_use(player, juedou, target, player) + drawEff + (jlsgAi.aiLethal(player, 1) ? -4 : 0);
					},
				})
				.set("drawEff", get.effect(player, { name: "draw" }, player, player))
				.set("juedou", get.autoViewAs({ name: "juedou", storage: { jlsg_yaowu: true } }, "unsure"))
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			await player.draw({ num: 1 });
			const hs = target.getCards("h");
			let card = hs.randomGet();
			if (!card) {
				return;
			}
			const juedou = get.autoViewAs({ name: "juedou", storage: { jlsg_yaowu: true } }, [card]),
				color = get.color(card, target);
			const next = target.useCard({
				card: juedou,
				cards: [card],
				targets: [player],
				noai: true,
			});
			target.addTempSkill(event.name + "_debuff");
			target
				.when({ player: "useCardEnd" })
				.filter(evt => evt === next)
				.then(async () => {
					target.removeSkill(event.name + "_debuff");
				});
			await next;
			if (color === "red") {
				await target.draw({ num: 1 });
			}
		},
		subSkill: {
			debuff: {
				charlotte: true,
				onremove: true,
				mod: {
					cardRespondable(card, player) {
						if (card.name === "sha") {
							return false;
						}
					},
				},
			},
		},
		ai: {
			directHit_ai: true,
			skillTagFilter(player, tag, arg) {
				return arg?.card?.storage?.["jlsg_yaowu"] && arg?.card?.name == "juedou";
			},
			order(skill, player) {
				const jlsgAi = lib.jlsg.ai;
				if (player.hasCards("h", { name: "sha" }) && !jlsgAi.aiNeedDefend(player)) {
					return jlsgAi.aiPhaseOrder(player, "attack") + 4;
				}
				return jlsgAi.aiNeedDefend(player) ? -1 : 0;
			},
			result: {
				player(player) {
					return 0.5 + (lib.jlsg.ai.aiNeedDefend(player) ? -1 : 0);
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai,
						juedou = get.autoViewAs({ name: "juedou", storage: { jlsg_yaowu: true } }, "unsure");
					return -(1 + jlsgAi.aiOffenseScore(target, player, 1) * 0.3 + (jlsgAi.aiLethal(player, 1) ? 2 : 0)) + get.effect_use(player, juedou, target, target) / 10;
				},
			},
			effect: {
				target(card, player, target, result2) {
					if (target === player || card.name !== "juedou" || !card.storage?.["jlsg_yaowu"]) {
						return;
					} else if (player.hasSkillTag("directHit_ai", true, { target, card }, true)) {
						return;
					}
					if (target.mayHaveSha(player, "respond")) {
						if (result2 < 0) {
							return -1;
						}
					}
				},
			},
		},
	},
	jlsg_yangwei: {
		init2(player, skill) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const next = checkUpgrade(player, skill, true);
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "damageEnd",
		},
		usable: 1,
		filter(event, player) {
			if (event.player === player) {
				return false;
			}
			return ["sha", "juedou"].includes(event.card?.name);
		},
		async cost(event, trigger, player) {
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.skill);
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: `令一名角色加1点体力上限，回复1点体力，摸两张牌，并令其本回合造成的伤害+1${upgrade && trigger.source === player ? "然后你可以摸两张牌并对一名其他角色造成1点伤害" : ""}。`,
					filterTarget: lib.filter.all,
					ai(target) {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai,
							att = jlsgAi.aiAttitude(player, target);
						return att * (3 + jlsgAi.aiAidScore(player, target, "recover") * 0.5 + jlsgAi.aiSupportScore(player, target, "draw", 2) * 0.3) + (att > 0 ? 1 : -5);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			await target.gainMaxHp(1);
			await target.recover(1);
			await target.draw({ num: 2 });
			target.addTempSkill(event.name + "_buff");
			const { checkUpgrade } = get.info("_jlsgsr_upgrade");
			const upgrade = checkUpgrade(player, event.name);
			if (upgrade && trigger.source === player) {
				const result = await player
					.chooseTarget({
						prompt: `${get.translation(event.name)}：是否摸两张牌并对一名其他角色造成一点伤害？`,
						filterTarget: lib.filter.notMe,
						ai(target) {
							const player = get.player(),
								jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
						},
					})
					.forResult();
				if (result?.bool && result.targets?.length) {
					const [targetx] = result.targets;
					player.logSkill(event.name, result.targets);
					await player.draw({ num: 2 });
					await targetx.damage();
				}
			}
		},
		subSkill: {
			buff: {
				charlotte: true,
				init2(player, skill) {
					let count = player.getStorage(skill, 0);
					player.setStorage(skill, ++count, true);
				},
				onremove: true,
				mark: true,
				marktext: "威",
				intro: {
					content: "本回合造成的伤害+#",
				},
				trigger: {
					source: "damageBegin1",
				},
				silent: true,
				async content(event, trigger, player) {
					trigger.num += player.getStorage(event.name, 0);
				},
			},
		},
	},
};

export default skills;
