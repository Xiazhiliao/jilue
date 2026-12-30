import { lib, game, ui, get, ai, _status } from "../../../../noname.js";

/** @type { importCharacterConfig['skill'] } */
const skills = {
	jlsg_fqym_tianxiang: {
		audio: "ext:极略/audio/skill:2",
		onChooseToUse(event) {
			if (!game.online) {
				event.set(
					"jlsg_fqym_tianxiang_history",
					event.player.getHistory("useCard", evt => evt.card.storage?.jlsg_fqym_tianxiang).map(evt => evt.card.name)
				);
			}
		},
		enable: "phaseUse",
		trigger: {
			player: ["damageBegin2"],
		},
		filter(event, player) {
			let used = event.jlsg_fqym_tianxiang_history || player.getHistory("useCard", evt => evt.card.storage?.jlsg_fqym_tianxiang).map(evt => evt.card.name);
			let cards = (_status.txcards || get.info("jlsg_fqym_tianxiang").getCards(player)).filter(info => !used.includes(info[2])),
				hand = player.getCards("he").filter(card => get.suit(card, player) == "heart");
			return cards.length && hand.length;
		},
		getCards(player) {
			let cards = lib.cardPile.standard
				.concat(lib.cardPile.extra)
				.filter(info => {
					return info[0] == "heart" && ["basic", "trick"].includes(get.type2(info[2], false));
				})
				.reduce((list, info) => {
					if (!list.some(infox => infox[2] == info[2] && infox[3] == info[3])) {
						list.push(["heart", "", info[2], info[3]]);
					}
					return list;
				}, []);
			if (!_status.txcards) {
				_status.txcards = cards;
			}
			return cards;
		},
		/** 天香虚拟牌选择评分：进攻时优先能压制敌人的牌，防守时优先自保/救人牌 */
		aiCardScore(link) {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai,
				event = get.event(),
				[_, __, name, nature] = link,
				key = `${name}|${nature || ""}`;
			event._jlsg_fqym_cache ??= {};
			let entry = event._jlsg_fqym_cache[key];
			if (!entry) {
				const vcard = get.autoViewAs({ name, nature, suit: "heart", storage: { jlsg_fqym_tianxiang: true } }, "unsure");
				entry = event._jlsg_fqym_cache[key] = {
					vcard,
					usable: player.hasUseTarget(vcard),
					usableAny: player.hasUseTarget(vcard, false),
					targets: game.filterPlayer(cur => cur != player && player.canUse(vcard, cur)),
				};
			}
			const { vcard, usable, usableAny, targets } = entry;
			if (!usable) {
				return 0;
			}
			const scene = jlsgAi.aiScene(player);
			let score = 0;
			if (name == "tao" || name == "shan" || name == "wuxie") {
				score = player.isDamaged() || jlsgAi.aiNeedDefend(player) ? 6 : 1;
			} else if (name == "sha" || name == "juedou" || name == "huogong" || get.tag(vcard, "damage")) {
				const foe = jlsgAi.aiBestTarget(player, targets, "attack");
				score = foe ? jlsgAi.aiOffenseScore(player, foe, 1, nature) * 1.2 + 2 : 0;
			} else {
				const target = jlsgAi.aiBestTarget(player, targets, "disrupt");
				if (target) {
					score = jlsgAi.aiTargetScore(player, target, "disrupt") * 0.5 + 1;
				} else if (usableAny) {
					score = 1;
				}
			}
			if (scene === "defend" && score > 0) {
				score *= 0.7;
			}
			return score;
		},
		/** 天香转移伤害目标评分：优先斩杀敌人，绝不转移给友方 */
		aiTransferScore(target) {
			const event = get.event(),
				player = event.player,
				trigger = event.getTrigger(),
				jlsgAi = lib.jlsg.ai,
				num = trigger.num || 1;
			if (target === player) {
				return -Infinity;
			}
			if (jlsgAi.aiAttitude(player, target) > 0) {
				return -10;
			}
			let score = jlsgAi.aiDamageScore(player, target, num, trigger.nature) * 2 + jlsgAi.aiTargetScore(player, target, "attack") + (jlsgAi.aiLethal(target, num) ? 4 : 0);
			if (jlsgAi.aiScene(player) === "defend") {
				score -= 1;
			}
			return score;
		},
		check(event, player) {
			return get.info("jlsg_fqym_tianxiang").filter(event, player);
		},
		chooseButton: {
			dialog(event, player) {
				let used = event.jlsg_fqym_tianxiang_history || player.getHistory("useCard", evt => evt.card.storage?.jlsg_fqym_tianxiang).map(evt => evt.card.name);
				let cards = (_status.txcards || get.info("jlsg_fqym_tianxiang").getCards(player)).filter(info => !used.includes(info[2]));
				return ui.create.dialog(`天香：选择要使用的红桃基本牌或普通锦囊牌`, [cards, "vcard"]);
			},
			filter({ link: [_, __, name, nature] }, player) {
				const vcard = get.autoViewAs({ name, nature, suit: "heart", storage: { jlsg_fqym_tianxiang: true } }, "unsure");
				return player.hasUseTarget(vcard);
			},
			check(button) {
				return get.info("jlsg_fqym_tianxiang").aiCardScore(button.link);
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_fqym_tianxiang_backup"));
				backup.viewAs = {
					name: links[0][2],
					nature: links[0][3],
					storage: {
						jlsg_fqym_tianxiang: true,
					},
				};
				return backup;
			},
			prompt(links, player) {
				return `选择${get.translation(get.autoViewAs(links[0], "unsure"))}`;
			},
		},
		async cost(event, trigger, player) {
			const used = player.getHistory("useCard", evt => evt.card.storage?.jlsg_fqym_tianxiang).map(evt => evt.card.name);
			const cards = (_status.txcards || get.info("jlsg_fqym_tianxiang").getCards(player)).filter(info => !used.includes(info[2])),
				hand = player.getCards("he").filter(card => get.suit(card, player) == "heart");
			if (!cards.length || !hand.length) {
				return;
			}
			let result = await player
				.chooseButton({
					createDialog: [`天香：选择要使用的红桃基本牌或普通锦囊牌`, [cards, "vcard"]],
					filterButton: get.info(event.skill).chooseButton.filter,
					ai: get.info(event.skill).chooseButton.check,
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				cost_data: {
					vcard: result.links?.[0],
				},
			};
		},
		popup: false,
		async content(event, trigger, player) {
			const {
				vcard: [_, __, name, nature],
			} = event.cost_data;
			const viewAs = { name, nature, storage: { jlsg_fqym_tianxiang: true } };
			game.broadcastAll(function (card) {
				lib.skill.jlsg_fqym_tianxiang_backup.viewAs = card;
			}, viewAs);
			const next = player.chooseToUse({
				openskilldialog: `###${get.prompt(event.name)}###将一张手牌当${get.translation(get.autoViewAs(viewAs))}使用`,
				position: "he",
				filterCard(card, player) {
					return get.suit(card) == "heart";
				},
				norestore: true,
				custom: {
					add: {},
					replace: { window() {} },
				},
				_backupevent: "jlsg_fqym_tianxiang_backup",
			});
			next.backup("jlsg_fqym_tianxiang_backup");
			const result = await next.forResult();
			if (!result.bool) {
				return;
			}
			// 描述仅“因受到伤害发动此技能”时才可转移伤害，出牌阶段主动发动不应询问
			if (trigger.name == "damage") {
				const result2 = await player
					.chooseTarget("将此伤害转移给一名其他角色")
					.set("filterTarget", lib.filter.notMe)
					.set("ai", target => get.info("jlsg_fqym_tianxiang").aiTransferScore(target))
					.forResult();
				if (result2?.bool && result2.targets?.length) {
					trigger.player = result2.targets[0];
				}
			}
		},
		subSkill: {
			backup: {
				audio: "jlsg_fqym_tianxiang",
				position: "he",
				selectCard: [1, 1],
				filterCard(card) {
					return get.suit(card) == "heart";
				},
				async precontent(event, trigger, player) {
					event.getParent().addCount = false;
				},
			},
		},
	},
	jlsg_fqym_hongyan: {
		audio: "ext:极略/audio/skill:2",
		mod: {
			suit(card, player) {
				if (get.suit(card, false) == "spade") {
					return "heart";
				}
			},
			ignoredHandcard(card, player) {
				if (get.suit(card, player) == "heart") {
					return true;
				}
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && get.suit(card, player) == "heart") {
					return false;
				}
			},
		},
		trigger: {
			player: ["loseAfter"],
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		forced: true,
		filter(event, player) {
			if (!event.getl) {
				return false;
			}
			let cards = event.getl(player)?.cards2 || [];
			return cards.some(card => get.suit(card, player) == "heart");
		},
		async content(event, trigger, player) {
			let bool = player.storage[event.name] ? false : true;
			player.setStorage(event.name, bool, true);
			if (bool) {
				await player.draw(2);
			} else {
				let { targets } = await player
					.chooseTarget("令一名其他角色失去1点体力")
					.set("filterTarget", lib.filter.notMe)
					.set("ai", target => {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiDamageScore(player, target, 1) * 2 + jlsgAi.aiTargetScore(player, target, "attack") + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
					})
					.forResult();
				if (targets) {
					await targets[0].loseHp();
				}
			}
		},
	},
	jlsg_jdjg_jieyin: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		trigger: {
			player: ["enterGame"],
			global: ["phaseBefore"],
		},
		filter(event, player) {
			return game.phaseNumber === 0 || event.name != "phase";
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player, "support");
			},
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiAidScore(player, player, "recover") + jlsgAi.aiSupportScore(player, player, "draw", player.countCards("e")) + jlsgAi.aiCardsValue(player.getCards("e"), player) * 0.1;
				},
			},
		},
		async content(event, trigger, player) {
			let current = player;
			while (current) {
				let num = current.countCards("e");
				if (num > 0) {
					await current.draw(num);
				}
				await current.recover();
				const list = lib.jlsg.typePBTY.equip
						.filter(([suit, number, name]) => {
							const subtype = get.subtype(name);
							if (current.countEmptySlot(subtype) > 0) {
								return current.canEquip(name);
							}
							return false;
						})
						.randomSort(),
					cards = [];
				for (let info of list) {
					const [suit, number, name, nature = null] = info;
					if (cards.some(card => get.subtype(card) == get.subtype(name))) {
						continue;
					}
					let card = lib.jlsg.createTempCard(name, suit, nature, number);
					if (card) {
						cards.push(card);
					}
					if (cards.length > 4) {
						break;
					}
				}
				if (cards.length) {
					for (let card of cards) {
						if (current.canEquip(card)) {
							await current.chooseUseTarget(card, true, "nopopup");
						}
					}
				}
				if (current == player) {
					current = (
						await player
							.chooseTarget(get.prompt2(event.name))
							.set("filterTarget", lib.filter.notMe)
							.set("ai", target => {
								const player = get.player(),
									jlsgAi = lib.jlsg.ai;
								return jlsgAi.aiAidScore(player, target, "recover") * 2 + jlsgAi.aiSupportScore(player, target, "draw", target.countCards("e")) + jlsgAi.aiTargetScore(player, target, "support") + target.countCards("e") * 1.5;
							})
							.forResult()
					)?.targets?.[0];
				} else {
					current = null;
				}
			}
		},
	},
	jlsg_jdjg_xiaoji: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		getIndex(event, player) {
			return event?.getl(player)?.es || [];
		},
		filter(event, player, triggername, card) {
			return card;
		},
		mark: true,
		marktext: "枭",
		intro: {
			mark(dialog, storage, player) {
				storage ??= player.getStorage("jlsg_jdjg_xiaoji", {
					e1: 0,
					e2: 0,
					e3: 0,
				});
				dialog.addText(`出杀次数+${storage.e1}\n`);
				dialog.addText(`手牌上限+${storage.e2}\n`);
				dialog.addText(`至其他角色距离-${storage.e3}`);
			},
		},
		async cost(event, trigger, player) {
			let str = ["摸一张牌"];
			switch (get.subtype(event.indexedData)) {
				case "equip1":
					str.push("然后可以对一名其他角色造成1点伤害");
					break;
				case "equip2":
				case "equip5":
					str.push("然后摸两张牌");
					break;
				case "equip3":
				case "equip4":
					str.push("然后弃置任意名其他角色至多共计两张牌");
					break;
				default:
					break;
			}
			str = str.length == 1 ? str[0] : str.join("，");
			event.result = await player
				.chooseBool(`###${get.prompt("jlsg_jdjg_xiaoji")}###${str}`)
				.set("ai", (event, player) => lib.jlsg.ai.aiSupportScore(player, player, "draw") > 0)
				.forResult();
			if (event.result?.bool) {
				event.result.cost_data = { subtype: get.subtype(event.indexedData) };
			}
		},
		mod: {
			cardUsable(card, player, num) {
				if (get.name(card, false) == "sha") {
					return (
						num +
						player.getStorage("jlsg_jdjg_xiaoji", {
							e1: 0,
							e2: 0,
							e3: 0,
						}).e1
					);
				}
			},
			maxHandcard(player, num) {
				return (
					num +
					player.getStorage("jlsg_jdjg_xiaoji", {
						e1: 0,
						e2: 0,
						e3: 0,
					}).e2
				);
			},
			globalFrom(from, to, current) {
				return (
					current -
					from.getStorage("jlsg_jdjg_xiaoji", {
						e1: 0,
						e2: 0,
						e3: 0,
					}).e3
				);
			},
		},
		async content(event, trigger, player) {
			const {
				cost_data: { subtype },
			} = event;
			await player.draw(1);
			let storage = player.getStorage(event.name, {
				e1: 0,
				e2: 0,
				e3: 0,
			});
			switch (subtype) {
				case "equip1": {
					const result = await player
						.chooseTarget("是否对一名其他角色造成1点伤害")
						.set("filterTarget", lib.filter.notMe)
						.set("ai", target => {
							const player = get.player(),
								jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiOffenseScore(player, target, 1) + (jlsgAi.aiLethal(target, 1) ? 3 : 0);
						})
						.forResult();
					if (result?.bool) {
						storage.e1++;
						player.setStorage(event.name, storage, true);
						await result.targets[0].damage(1, player);
					}
					break;
				}
				case "equip2":
				case "equip5": {
					const result = await player
						.chooseBool("是否摸两张牌")
						.set("ai", (event, player) => lib.jlsg.ai.aiSupportScore(player, player, "draw", 2) > 0)
						.forResult();
					if (result?.bool) {
						storage.e2++;
						player.setStorage(event.name, storage, true);
						await player.draw(2);
					}
					break;
				}
				case "equip3":
				case "equip4": {
					const chooseTarget1 = await player
						.chooseTarget("是否弃置一名其他角色一张牌")
						.set("filterTarget", (_, player, target) => {
							return target != player && target.countDiscardableCards(player, "he");
						})
						.set("ai", target => get.effect(target, { name: "guohe_copy2" }, get.player(), get.player()))
						.forResult();
					if (chooseTarget1?.bool) {
						const discardPlayerCard1 = await player
							.discardPlayerCard(chooseTarget1.targets[0], "he", 1)
							.set("ai", button => lib.jlsg.ai.aiCardWeight(button.link, get.event().target, get.player()))
							.forResult();
						if (discardPlayerCard1.bool) {
							storage.e3++;
							player.setStorage(event.name, storage, true);
							const chooseTarget2 = await player
								.chooseTarget("是否弃置一名其他角色一张牌")
								.set("filterTarget", (_, player, target) => {
									return target != player && target.countDiscardableCards(player, "he");
								})
								.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt") + lib.jlsg.ai.aiCardsValue(target.getCards("he"), get.player()) * 0.1)
								.forResult();
							if (chooseTarget2?.bool) {
								await player
									.discardPlayerCard(chooseTarget2.targets[0], "he", 1)
									.set("ai", button => lib.jlsg.ai.aiCardWeight(button.link, get.event().target, get.player()))
									.forResult();
							}
						}
					}
					break;
				}
				default:
					break;
			}
		},
		ai: {
			noe: true,
			reverseEquip: true,
			effect: {
				target(card, player, target, current) {
					if (get.type(card) == "equip" && !get.cardtag(card, "gifts")) {
						return [1, 3];
					}
				},
			},
		},
	},
	jlsg_syqj_wusheng: {
		audio: "ext:极略/audio/skill:2",
		enable: ["chooseToRespond", "chooseToUse"],
		viewAs: { name: "sha" },
		viewAsFilter(player) {
			return player.countCards("hes", { color: "red" }) != 0;
		},
		position: "hes",
		filterCard(card, player) {
			return get.color(card) == "red";
		},
		prompt: "将一张红色牌当杀使用或打出",
		check(card) {
			const player = get.player();
			return lib.jlsg.ai.aiSpendCardScore(card, player) + (get.event().name == "chooseToRespond" ? 1 : 0);
		},
		group: "jlsg_syqj_wusheng_useCard",
		subSkill: {
			useCard: {
				sourceSkill: "jlsg_syqj_wusheng",
				audio: "jlsg_syqj_wusheng",
				trigger: { player: "useCardToPlayered" },
				filter(event, player) {
					return event.card?.name == "sha" && event.skill === "jlsg_syqj_wusheng" && event.isFirstTarget;
				},
				direct: true,
				async content(event, trigger, player) {
					await player.draw(1);
					const result = await player
						.chooseToDiscard(`###${get.prompt(event.name, trigger.targets)}###弃置一~三张手牌，然后目标弃置等量的牌`, [1, 3])
						.set("complexCard", true)
						.set("ai", card => lib.jlsg.ai.aiSpendCardScore(card, get.player()) - 1 - (get.color(card) == "red" ? 1 : 0) - 1.5 * ui.selected.cards.length)
						.forResult();
					if (!result?.bool) {
						return;
					}
					const num = result.cards.length;
					for (let target of trigger.targets.sortBySeat()) {
						if (target.countDiscardableCards(target, "he")) {
							await target.chooseToDiscard("he", true, num);
						}
					}
					trigger.getParent().baseDamage += num;
					if (player.isPhaseUsing(true)) {
						player.addTempSkill("jlsg_syqj_wusheng_buff", ["phaseChange", "phaseUseAfter"]);
						player.addMark("jlsg_syqj_wusheng_buff", num, false);
					}
				},
			},
			buff: {
				onremove(player) {
					player.clearMark("jlsg_syqj_wusheng_buff", false);
				},
				mod: {
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + player.countMark("jlsg_syqj_wusheng_buff");
						}
					},
				},
			},
		},
		ai: {
			respondSha: true,
			skillTagFilter(player) {
				if (!player.countCards("hes", { color: "red" })) {
					return false;
				}
			},
		},
	},
	jlsg_sslh_luoshen: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		frequent: true,
		async content(event, trigger, player) {
			event.cards ??= [];
			while (true) {
				const judgeEvent = player
					.judge(card => {
						const evt = get.event().getParent("jlsg_sslh_luoshen");
						if (!evt) {
							return 0;
						}
						if (evt.cards.some(c => get.number(c) == get.number(card))) {
							return -1.5;
						}
						return 1.5;
					})
					.set("judge2", result => result.bool);
				if (get.mode() != "guozhan" && !player.hasSkillTag("rejudge")) {
					judgeEvent.set("callback", async (event, trigger, player) => {
						if (get.position(event.card, true) == "o") {
							await player.gain(event.card, "gain2");
						}
					});
				} else {
					judgeEvent.set("callback", async (event, trigger, player) => {
						event.getParent().orderingCards.remove(event.card);
					});
				}
				let result = await judgeEvent.forResult();
				event.cards.push(result.card);
				if (result?.bool && result?.card) {
					let result = await player
						.chooseBool("是否再次发动【洛神】？")
						.set("frequentSkill", "jlsg_sslh_luoshen")
						.set("ai", (event, player) => lib.jlsg.ai.aiSupportScore(player, player, "draw") > 0)
						.forResult();
					if (!result?.bool) {
						break;
					}
				} else {
					let number = get.number(event.cards[event.cards.length - 1]);
					if (number) {
						player.addTempSkill("jlsg_sslh_luoshen_hand");
						player.setStorage("jlsg_sslh_luoshen_hand", number, true);
					}
					break;
				}
			}
			// 循环结束后统一收取仍在弃牌堆/处理区的生效判定牌，避免最后一次判定漏收
			if (event.cards.someInD("od")) {
				await player.gain(event.cards.filterInD("od"), "gain2");
			}
		},
		subSkill: {
			hand: {
				charlotte: true,
				onremove: true,
				mod: {
					maxHandcard(player, num) {
						return num + player.storage.jlsg_sslh_luoshen_hand;
					},
				},
			},
		},
	},
	jlsg_sslh_qingguo: {
		audio: "ext:极略/audio/skill:2",
		mod: {
			aiValue(player, card, num) {
				if (get.name(card) != "shan" && get.color(card) != "black") {
					return;
				}
				let cards = player.getCards("hs", function (card) {
					return get.name(card) == "shan" || get.color(card) == "black";
				});
				cards.sort(function (a, b) {
					return (get.name(b) == "shan" ? 1 : 2) - (get.name(a) == "shan" ? 1 : 2);
				});
				let geti = function () {
					if (cards.includes(card)) {
						return cards.indexOf(card);
					}
					return cards.length;
				};
				if (get.name(card) == "shan") {
					return Math.min(num, [6, 4, 3][Math.min(geti(), 2)]) * 0.6;
				}
				return Math.max(num, [6.5, 4, 3][Math.min(geti(), 2)]);
			},
			aiUseful(player, card, num) {
				return get.info("jlsg_sslh_qingguo").mod.aiValue.apply(this, arguments);
			},
		},
		locked: false,
		trigger: { target: "useCardToTargeted" },
		filter(event, player) {
			return event.player != player && event.card && (event.card.name == "sha" || get.type(event.card) == "trick") && player.getCards("h").some(card => get.color(card) == "black");
		},
		/** 倾国弃牌评分：以免伤收益为主，黑桃牌兼顾对来源的体力流失 */
		aiDiscardScore(card) {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai,
				{ target, cardx } = get.event();
			const avoid = -2.5 * get.effect(player, cardx, target, player);
			const spade = get.suit(card) == "spade" ? jlsgAi.aiDamageScore(player, target, 1) / 4 : 0;
			return avoid + spade + jlsgAi.aiSpendCardScore(card, player);
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard(get.prompt2("jlsg_sslh_qingguo"))
				.set("ai", card => get.info("jlsg_sslh_qingguo").aiDiscardScore(card))
				.set("filterCard", card => get.color(card) == "black")
				.set("position", "h")
				.set("cardx", trigger.card)
				.set("target", trigger.player)
				.set("chooseonly", true)
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			trigger.getParent().excluded.add(player);
			if (get.suit(event.cards[0]) != "spade") {
				return;
			}
			const result = await player
				.chooseBool(`是否令${get.translation(trigger.player)}失去1点体力？`)
				.set("ai", (event, player) => {
					const trigger = event.getTrigger(),
						jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiShouldTrigger(player, jlsgAi.aiDamageScore(player, trigger.player, 1) + (jlsgAi.aiLethal(trigger.player, 1) ? 2 : 0), 0, { threshold: 0.3 });
				})
				.forResult();
			if (result.bool) {
				trigger.player.loseHp();
				if (trigger.player.ai.shown > player.ai.shown) {
					player.addExpose(0.3);
				}
			}
		},
	},
	jlsg_spwq_wushuang: {
		audio: "ext:极略/audio/skill:2",
		locked: false,
		mod: {
			cardUsable(card, player, num) {
				if (get.event().skill == "jlsg_spwq_wushuang") {
					return Infinity;
				} else if (card?.storage?.jlsg_spwq_wushuang) {
					return Infinity;
				}
			},
			targetInRange(card) {
				if (get.event().skill == "jlsg_spwq_wushuang") {
					return true;
				} else if (card?.storage?.jlsg_spwq_wushuang) {
					return true;
				}
			},
		},
		hiddenCard(player, name) {
			if (name == "sha") {
				return player.countCards("h");
			}
		},
		onChooseToUse(event) {
			if (game.online) {
				return;
			}
			let bool = true,
				num = event.player.getHistory("useCard", evt => {
					if (evt.skill != "jlsg_spwq_wushuang") {
						return false;
					}
					return evt.card.storage?.jlsg_spwq_wushuang_double;
				}).length,
				history = event.player.getHistory("useSkill", evt => {
					if (evt.skill != "jlsg_spwq_wushuang") {
						return false;
					}
					return !evt.targets;
				}).length;
			if (history > num) {
				bool = false;
			}
			event.set("jlsg_spwq_wushuang", bool);
		},
		enable: "chooseToUse",
		filter(event, player) {
			let check = event.jlsg_spwq_wushuang;
			if (check === undefined) {
				// 联机端跳过 onChooseToUse，需以同样的次数规则回退判断
				const num = player.getHistory("useCard", evt => {
						if (evt.skill != "jlsg_spwq_wushuang") {
							return false;
						}
						return evt.card.storage?.jlsg_spwq_wushuang_double;
					}).length,
					history = player.getHistory("useSkill", evt => {
						if (evt.skill != "jlsg_spwq_wushuang") {
							return false;
						}
						return !evt.targets;
					}).length;
				check = history <= num;
			}
			if (!check) {
				return false;
			}
			if (!player.countCards("h") || player.countCards("h") != player.countDiscardableCards(player, "h")) {
				return false;
			}
			let vcard = get.autoViewAs({ name: "sha", isCard: true, storage: { jlsg_spwq_wushuang: true }, cards: [] }, []);
			return event.filterCard(vcard, player, event);
		},
		viewAsFilter(player) {
			if (!player.countCards("h") || player.countCards("h") != player.countDiscardableCards(player, "h")) {
				return false;
			}
			let num = player.getHistory("useCard", evt => {
					if (evt.skill != "jlsg_spwq_wushuang") {
						return false;
					}
					return evt.card.storage?.jlsg_spwq_wushuang_double;
				}).length,
				history = player.getHistory("useSkill", evt => {
					if (evt.skill != "jlsg_spwq_wushuang") {
						return false;
					}
					return !evt.targets;
				});
			return history.length <= num;
		},
		viewAs() {
			return {
				name: "sha",
				isCard: true,
				storage: { jlsg_spwq_wushuang: true },
				cards: [],
			};
		},
		/** 无双效果选择：移出全部区域牌侧重拆解资源，技能无效侧重封锁核心技能 */
		aiChoiceScore(link, target) {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai;
			if (jlsgAi.aiAttitude(player, target) > 0) {
				return 0;
			}
			const cardValue = jlsgAi.aiCardsValue(target.getCards("hej"), player);
			if (link == 0) {
				return 1 + cardValue * 0.4 + target.getVCards("j").length * 1.5;
			}
			let skillValue = 0;
			for (const skill of target.getSkills(null, false, false)) {
				skillValue += Math.max(0, jlsgAi.aiSkillValue(skill, target));
			}
			return 1 + skillValue * 0.5 + (target.hp <= 2 ? 1 : 0);
		},
		position: "h",
		filterCard: lib.filter.cardDiscardable,
		selectCard: -1,
		prompt: "无双：是否弃置所有手牌并摸等量张牌，视为使用【杀】？",
		lose: false,
		log: false,
		async precontent(event, _, player) {
			player.logSkill("jlsg_spwq_wushuang");
			let hs = player.getDiscardableCards(player, "h");
			await player.discard(hs);
			event.result.card.cards = [];
			event.result.cards = [];
			if (hs.some(i => get.subtype(i) == "equip1")) {
				event.result.card.storage.jlsg_spwq_wushuang_double = true;
			}
			if (player.isIn()) {
				await player.draw(hs.length);
			}
		},
		group: ["jlsg_spwq_wushuang_useCardTo"],
		subSkill: {
			useCardTo: {
				trigger: { player: "useCardToPlayered" },
				filter(event, player, name) {
					const target = event.target;
					if (!target || !target.isIn() || event.getParent().excluded.includes(target)) {
						return false;
					}
					return event.card.name == "sha" && event.card.storage?.jlsg_spwq_wushuang;
				},
				async cost(event, trigger, player) {
					const target = trigger.target;
					if (!target.isIn()) {
						return;
					}
					event.result = {
						bool: true,
						targets: [target],
					};
					if (trigger.card.storage.jlsg_spwq_wushuang_double) {
						event.result.cost_data = { choice: [0, 1] };
					} else {
						const result = await player
							.chooseButton(true, [
								get.prompt("jlsg_spwq_wushuang", target),
								[
									[
										[0, `将${get.translation(target)}区域里所有牌于本回合内移出游戏`],
										[1, `令${get.translation(target)}所有技能本回合无效`],
									],
									"textbutton",
								],
							])
							.set("target", target)
							.set("ai", button => get.info("jlsg_spwq_wushuang").aiChoiceScore(button.link, get.event().target))
							.forResult();
						if (result?.bool && result.links?.length) {
							event.result.cost_data = { choice: result.links };
						} else {
							// 未选定效果时不得进入 content，否则解构 cost_data 会抛错
							event.result.bool = false;
						}
					}
				},
				async content(event, trigger, player) {
					if (!trigger.parent.jlsg_spwq_wushuang_damage) {
						trigger.parent.jlsg_spwq_wushuang_damage = true;
						trigger.parent.baseDamage *= 2;
						trigger.parent.extraDamage = (trigger.parent.extraDamage || 0) * 2;
					}
					const target = trigger.target,
						{ choice = [] } = event.cost_data || {};
					if (choice.includes(0) && target.countCards("hej")) {
						target.addTempSkill("jlsg_spwq_wushuang_lose");
						await target.addToExpansion("log", "giveAuto", target.getCards("hej"), target).set("gaintag", ["jlsg_spwq_wushuang"]);
					}
					if (choice.includes(1)) {
						target.addTempSkill("baiban");
					}
				},
			},
			lose: {
				forced: true,
				popup: false,
				charlotte: true,
				onremove(player) {
					let cards = player.getExpansions("jlsg_spwq_wushuang");
					if (cards.length) {
						player.gain(cards, "draw");
						game.log(player, "收回了" + get.cnNumber(cards.length) + "张“无双”牌");
					}
				},
				mark: true,
				intro: {
					markcount: "expansion",
					mark(dialog, storage, player) {
						const cards = player.getExpansions("jlsg_spwq_wushuang");
						if (player.isUnderControl() || player == game.me) {
							dialog.addAuto(cards);
						} else {
							return "共有" + get.cnNumber(cards.length) + "张牌";
						}
					},
				},
			},
		},
		ai: {
			respondSha: true,
			skillTagFilter(player) {
				return !!get.info("jlsg_spwq_wushuang").viewAsFilter(player);
			},
			order(item, player) {
				const jlsgAi = lib.jlsg.ai;
				return get.order({ name: "sha" }, player) + (jlsgAi.aiScene(player || get.player()) === "defend" ? 5 : -0.1);
			},
			result: {
				target(player, target) {
					if (!target) {
						return;
					}
					const jlsgAi = lib.jlsg.ai;
					if (jlsgAi.aiAttitude(player, target) > 0) {
						return -20;
					}
					if (jlsgAi.aiNeedDefend(player) && !player.countCards("h", "tao")) {
						return 0;
					}
					const gain = jlsgAi.aiOffenseScore(player, target, 2) + (jlsgAi.aiLethal(target, 2) ? 4 : 0) + jlsgAi.aiCardsValue(target.getCards("hej"), player) * 0.2;
					if (!jlsgAi.aiShouldTrigger(player, gain, jlsgAi.aiCardsValue(player.getCards("h"), player) / 3)) {
						return 0;
					}
					return -Math.min(6, 1.5 + gain / 4);
				},
			},
			basic: {
				useful: [5, 3, 1],
				value: [5, 3, 1],
			},
			tag: {
				respond: 1,
				respondShan: 1,
				damage(card) {
					if (game.hasNature(card, "poison")) {
						return;
					}
					return 2;
				},
				natureDamage(card) {
					if (game.hasNature(card, "linked")) {
						return 2;
					}
				},
				fireDamage(card, nature) {
					if (game.hasNature(card, "fire")) {
						return 2;
					}
				},
				thunderDamage(card, nature) {
					if (game.hasNature(card, "thunder")) {
						return 2;
					}
				},
				poisonDamage(card, nature) {
					if (game.hasNature(card, "poison")) {
						return 2;
					}
				},
			},
		},
	},
	jlsg_smdq_lijian: {
		audio: "ext:极略/audio/skill:2",
		enable: ["phaseUse", "chooseToRespond"],
		filter(event, player) {
			let juedou = get.autoViewAs({ name: "juedou", isCard: true }, []);
			if (event.type == "phase") {
				if (player.hasSkill("jlsg_smdq_lijian_used")) {
					return false;
				}
				return game.hasPlayer(cur => cur.hasUseTarget(juedou));
			} else if (event.getParent().name == "juedou") {
				if (
					!player.countCards("h", card => {
						const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
						return mod2 !== false;
					})
				) {
					return false;
				}
				return event.filterCard(get.autoViewAs({ name: "sha", isCard: false }, "unsure"), player, event);
			}
			return false;
		},
		complexCard: true,
		selectCard() {
			if (get.event().type == "phase") {
				return [0, 0];
			}
			return [1, 1];
		},
		filterCard(card, player, event) {
			const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
			return mod2 !== false;
		},
		discard: false,
		targetprompt: ["先决斗", "后决斗"],
		selectTarget() {
			if (get.event().type == "phase") {
				return [2, 2];
			}
			return [0, 0];
		},
		filterTarget(card, player, target) {
			let juedou = get.autoViewAs({ name: "juedou", isCard: true }, []);
			if (!ui.selected.targets.length) {
				return target.hasUseTarget(juedou);
			}
			return target.canUse(juedou, ui.selected.targets[0]);
		},
		multitarget: true,
		/** 离间决斗承受端评分：缺杀、低体力、高威胁者更适合作为被决斗方 */
		aiDuelHarm(target) {
			const jlsgAi = lib.jlsg.ai,
				shas = target.countCards("h", "sha");
			return Math.max(0, jlsgAi.aiTargetScore(get.player(), target, "attack")) * 0.3 + (target.hp <= 2 ? 2 : 0) + (shas == 0 ? 2 : shas == 1 ? 0.5 : -1);
		},
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		prompt() {
			const event = get.event();
			if (event.type == "phase") {
				return "离间：出牌阶段限一次，你可以令两名角色依次对对方使用决斗（不能被【无懈可击】响应），直到其中一名角色进入濒死或以此法没有造成伤害";
			}
			return "离间：将任意手牌当【杀】打出响应【决斗】";
		},
		async content(event, trigger, player) {
			const evt = event.getParent(2);
			if (evt.type == "phase") {
				player.addTempSkill("jlsg_smdq_lijian_used", "phaseUseAfter");
				player.setStorage("jlsg_smdq_lijian_dying", event.targets, true);
				player.addSkill("jlsg_smdq_lijian_dying");
				let turn = event.targets[0],
					other = event.targets[1];
				const card = get.autoViewAs({ name: "juedou", isCard: true, storage: { jlsg_smdq_lijian: true } }, []);
				while (turn.isIn() && other.isIn()) {
					const next = turn.useCard(other, card, "nowuxie");
					await next;
					let source =
						other.hasHistory("sourceDamage", evt => {
							return evt.num > 0 && evt.getParent("useCard") == next;
						}) ||
						turn.hasHistory("sourceDamage", evt => {
							return evt.num > 0 && evt.getParent("useCard") == next;
						});
					if (!source || !player.hasStorage("jlsg_smdq_lijian_dying")) {
						break;
					}
					let storage = turn;
					turn = other;
					other = storage;
				}
				player.removeSkill("jlsg_smdq_lijian_dying");
			} else {
				const card = get.autoViewAs({ name: "sha", isCard: false }, event.cards);
				delete evt.result.skill;
				delete evt.result.used;
				evt.result.card = card;
				evt.result.cards = event.cards;
				evt.redo();
			}
		},
		subSkill: {
			used: {
				charlotte: true,
			},
			dying: {
				charlotte: true,
				onremove: true,
				trigger: {
					global: "dying",
				},
				filter(event, player) {
					return player.hasStorage("jlsg_smdq_lijian_dying", event.player);
				},
				silent: true,
				async content(event, trigger, player) {
					player.removeSkill(event.name);
				},
			},
		},
		ai: {
			expose: 0.4,
			threaten: 4.8,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 5;
			},
			presha: true,
			respondSha: true,
			skillTagFilter(player, tag, arg) {
				if (!player.countCards("h")) {
					return false;
				}
				if (arg == "use") {
					return false;
				}
				return true;
			},
			result: {
				target(player, target) {
					const info = get.info("jlsg_smdq_lijian"),
						jlsgAi = lib.jlsg.ai,
						harm = info.aiDuelHarm(target);
					if (!ui.selected.targets.length) {
						return -(0.5 + harm) * (jlsgAi.aiAttitude(player, target) > 0 ? 0.2 : 1);
					}
					const card = get.autoViewAs({ name: "juedou", isCard: true, storage: { jlsg_smdq_lijian: true } }, []),
						eff = get.effect(target, card, ui.selected.targets[0], player);
					return -Math.max(0.5, eff * 0.5 + harm * 0.3);
				},
			},
		},
	},
	jlsg_smdq_biyue: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			let num = game.filterPlayer(cur => cur != player).reduce((n, t) => n + get.effect(t, { name: "shunshou_copy" }, player, player) + jlsgAi.aiCardsValue(t.getGainableCards(player, "he"), player) * (jlsgAi.aiAttitude(player, t) < 0 ? 0.1 : 0.02), 0);
			if (Array.from(ui.discardPile.childNodes).length) {
				num += 1;
			}
			if (_status.pileTop) {
				num += 1;
			}
			return num > (jlsgAi.aiNeedDefend(player) ? 0.2 : 1);
		},
		async content(event, trigger, player) {
			const targets = game.filterPlayer(cur => cur != player),
				cards = [],
				lose_list = [];
			let position = ["h", "e" /*"j"*/];
			for (let target of targets) {
				let cardsx = [];
				for (let i of position) {
					if (target.countGainableCards(player, i)) {
						let card = target.getGainableCards(player, i).randomGet();
						cardsx.add(card);
						cards.add(card);
					}
				}
				if (cardsx.length) {
					lose_list.push([target, cardsx]);
				}
			}
			const otherCards = [];
			if (_status.pileTop) {
				let card = Array.from(ui.cardPile.childNodes).randomGet();
				otherCards.add(card);
				cards.add(card);
			}
			if (Array.from(ui.discardPile.childNodes).length) {
				let card = Array.from(ui.discardPile.childNodes).randomGet();
				otherCards.add(card);
				cards.add(card);
			}
			if (!cards.length) {
				return;
			}
			await game
				.loseAsync({
					player,
					cards,
					lose_list,
					otherCards,
					animate: "giveAuto",
				})
				.setContent(lib.jlsg.gaincardToOne);
		},
	},
	jlsg_gygs_angyang: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCardToPlayered",
			target: "useCardToTargeted",
		},
		filter(event, player, name) {
			if (!["sha", "juedou"].includes(event.card.name)) {
				return false;
			}
			let giver;
			if (name == "useCardToPlayered") {
				if (event.targets.length != 1) {
					return false;
				}
				giver = event.target;
			} else {
				giver = event.player;
			}
			return giver.countGainableCards(player, "h");
		},
		/** 昂扬取牌及后续出牌的综合收益评分 */
		aiTakeScore(giver, card) {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai,
				gain = jlsgAi.aiCardsValue(giver.getGainableCards(player, "h"), player) * (jlsgAi.aiAttitude(player, giver) < 0 ? 0.3 : -0.5),
				follow = get.effect(giver, card, player, player);
			return gain + follow - (jlsgAi.aiNeedDefend(player) && giver.countCards("h", "tao") ? 1 : 0);
		},
		async cost(event, trigger, player) {
			let giver;
			if (event.triggername == "useCardToPlayered") {
				giver = trigger.target;
			} else {
				giver = trigger.player;
			}
			let name = ["sha", "juedou"].filter(i => trigger.card.name != i)[0];
			const card = get.autoViewAs({ name }, []);
			event.result = await player
				.gainPlayerCard("h", giver)
				.set("prompt", get.prompt("jlsg_gygs_angyang", giver))
				.set("prompt2", lib.translate["jlsg_gygs_angyang_info"])
				.set("ai", () => get.event().check > 0.5)
				.set("check", get.info("jlsg_gygs_angyang").aiTakeScore(giver, card))
				.set("logSkill", ["jlsg_gygs_angyang", giver])
				.set("chooseonly", true)
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [giver];
				event.result.cost_data = { card };
			}
		},
		popup: false,
		async content(event, trigger, player) {
			const {
				targets: [target],
				cards,
				cost_data: { card },
			} = event;
			await player.gain(cards, target, "bySelf");
			player
				.when({ global: "useCardAfter" })
				.filter(evt => evt.card == trigger.card)
				.then(async (event, trigger, player) => {
					if (!target.countCards("h")) {
						return;
					}
					if (player.canUse(card, target, false)) {
						await player.useCard(card, target, false);
					}
				});
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (!["sha", "juedou"].includes(card.name)) {
						return;
					}
					if (player.countGainableCards(target, "h")) {
						return [1, 0.5, 1, -0.5];
					}
				},
				player(card, player, target) {
					if (!["sha", "juedou"].includes(card.name)) {
						return;
					}
					if (target.countGainableCards(player, "h")) {
						return [1, 0.5, 1, -0.5];
					}
				},
			},
		},
	},
	jlsg_gygs_weifeng: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseZhunbeiBegin" },
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			return player.canCompare(event.player);
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				rate = jlsgAi.aiCompareWinRate(player, event.player);
			return jlsgAi.aiAttitude(player, event.player) < 0 && jlsgAi.aiShouldTrigger(player, rate * 6 - (1 - rate) * 4, 0, { threshold: 0.5, attackBonus: 0.5 });
		},
		logTarget: "player",
		async content(event, trigger, player) {
			const { player: target } = trigger;
			const result = await player.chooseToCompare(target).forResult();
			if (result.winner == player) {
				await player.draw(2);
				if (player.canUse("sha", target, false)) {
					await player.useCard({ name: "sha", isCard: true }, target, false);
				}
			} else {
				const result = await player
					.chooseBool(`威风：是否令${get.translation(target)}摸两张牌并视为对你使用一张【杀】？`)
					.set("ai", (event, player) => {
						const target = event.getTrigger().player,
							jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiAttitude(player, target) > 0 && jlsgAi.aiAidScore(player, target, "draw", 2) > 2;
					})
					.forResult();
				if (result?.bool) {
					await target.draw(2);
					if (target.canUse("sha", player, false)) {
						await target.useCard({ name: "sha", isCard: true }, player, false);
					}
				}
			}
		},
	},
	jlsg_lffw_lingxin: {
		audio: "ext:极略/audio/skill:2",
		mod: {
			ignoredHandcard(card, player) {
				if (card.hasGaintag("jlsg_lffw_lingxin")) {
					return true;
				}
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && card.hasGaintag("jlsg_lffw_lingxin")) {
					return false;
				}
			},
			cardUsable(card, player, num) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_lffw_lingxin"))) {
					return Infinity;
				}
			},
		},
		trigger: {
			player: "useCard",
		},
		filter(event, player) {
			return get.type2(event.card) == "trick";
		},
		locked: false,
		frequent: true,
		prompt: "是否发动【灵心】？",
		prompt2: "摸一张牌并从牌堆中获得一张基本牌，以此法获得的基本牌不计入手牌上限，且无次使用数限制",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiSupportScore(player, player, "draw", 2) > (jlsgAi.aiNeedDefend(player) ? 0 : 0.5);
		},
		async content(event, trigger, player) {
			await player.draw(1);
			const card = get.cardPile2(card => get.type(card) == "basic");
			if (card) {
				const next = player.gain(card, "draw");
				next.gaintag.add("jlsg_lffw_lingxin");
				await next;
			}
		},
		ai: {
			threaten: 1.4,
			noautowuxie: true,
		},
	},
	jlsg_lffw_jiqiao: {
		mod: {
			targetInRange(card, player, target, now) {
				if (get.type2(card) == "trick") {
					return true;
				}
			},
		},
		trigger: {
			player: ["useCard2", "phaseDrawBegin2"],
		},
		filter(event, player) {
			if (event.name != "useCard") {
				return !event.numFixed;
			}
			return get.type2(event.card) == "trick";
		},
		forced: true,
		async content(event, trigger, player) {
			if (trigger.name == "useCard") {
				trigger.directHit.addArray(game.filterPlayer(current => current != player));
			} else {
				const cards = Array.from(ui.cardPile.childNodes)
					.filter(card => get.type(card) == "trick")
					.reduce((cards, card) => {
						if (!cards.some(i => i.name == card.name)) {
							cards.add(card);
						}
						return cards;
					}, []);
				if (cards.length) {
					await player.gain(cards, "draw2", "log");
				}
			}
		},
	},
	jlsg_shhs_tiandu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["phaseZhunbeiBegin", "judgeEnd"] },
		filter(event, player) {
			if (event.name == "judge") {
				return get.position(event.result.card, true) == "o";
			}
			return true;
		},
		prompt: () => get.prompt("jlsg_shhs_tiandu"),
		prompt2: "你可以随机摸一至三张牌",
		frequent: "check",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiSupportScore(player, player, "draw", 2) > (jlsgAi.aiNeedDefend(player) ? 0 : 0.5);
		},
		async content(event, trigger, player) {
			event.num = Math.floor(event.getRand() * 3 + 1);
			await player.draw(event.num);
		},
		group: "jlsg_shhs_tiandu_shandian",
		subSkill: {
			shandian: {
				audio: "jlsg_shhs_tiandu",
				trigger: { global: ["gainAfter", "loseAsyncAfter"] },
				getIndex(event, player) {
					if (typeof event.getg != "function") {
						return [];
					}
					return game.filterPlayer(current => event.getg(current)?.length).sortBySeat();
				},
				filter(event, player, triggername, target) {
					return event.getg(target).length >= 3;
				},
				prompt: (event, player, triggername, target) => get.prompt("jlsg_shhs_tiandu", target),
				prompt2: "令其进行【闪电】判定",
				check(event, player, triggername, target) {
					let damageEffect = get.damageEffect(target, undefined, player, "thunder"),
						att = get.attitude(player, target);
					if (_status.pileTop?.isKnownBy(player)) {
						let result = {
							card: _status.pileTop,
							name: _status.pileTop.name,
							number: get.number(_status.pileTop),
							suit: get.suit(_status.pileTop),
							color: get.color(_status.pileTop),
						};
						if (lib.card.shandian.judge(_status.pileTop) < 0) {
							result.bool = false;
						} else if (lib.card.shandian.judge(_status.pileTop) > 0) {
							result.bool = true;
						} else {
							result.bool = null;
						}
						get.event().cardname = "shandian";
						game.checkMod(target, result, "judge", target);
						delete get.event().cardname;
						if (result.bool && damageEffect >= 0) {
							if (att > 0) {
								return true;
							}
							return damageEffect >= 0;
						}
						if (att < 0) {
							return true;
						}
					}
					if (att < 0) {
						if (
							player.getHistory("useSkill", evt => {
								if (!evt.skill.startsWith("jlsg_shhs_tiandu_shandian")) {
									return false;
								}
								return evt.targets?.includes(target);
							}).length > 3
						) {
							return false;
						}
						return true;
					}
					return false;
				},
				logTarget: (event, player, triggername, target) => target,
				async content(event, trigger, player) {
					await event.targets[0].executeDelayCardEffect("shandian");
				},
				ai: {
					effect: {
						target(card, player, target) {
							if (get.type(card) == "delay") {
								return [1, 1];
							}
						},
					},
				},
			},
		},
	},
	jlsg_shhs_yiji: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["phaseJieshuBegin", "damageEnd"] },
		getIndex(event, player) {
			if (event.name == "phaseJieshu") {
				return 1;
			}
			return event.num;
		},
		filter(event, player, triggername, num) {
			return num;
		},
		/** 遗计观看来源选择：比较敌人手牌价值与牌堆顶稳定收益 */
		aiSourceChoice(player, list, targets, cardPileLength) {
			const jlsgAi = lib.jlsg.ai;
			let roleEff = 0;
			if (list.includes("角色")) {
				for (const target of targets) {
					roleEff = Math.max(roleEff, jlsgAi.aiCardsValue(target.getCards("h"), target) * (jlsgAi.aiAttitude(player, target) < 0 ? 0.2 : 0.05));
				}
			}
			const pileEff = list.includes("牌堆") ? Math.min(4, cardPileLength) * (jlsgAi.aiNeedDefend(player) ? 1.2 : 0.7) : 0;
			return pileEff > roleEff ? "牌堆" : "角色";
		},
		async cost(event, trigger, player) {
			const cardPileLength = ui.cardPile.childElementCount,
				targets = game.filterPlayer(current => current.countCards("h") && current.isMaxHandcard());
			const list = ["牌堆", "角色"];
			if (!cardPileLength) {
				list.remove("牌堆");
			}
			if (!targets.length) {
				list.remove("角色");
			}
			if (!list.length) {
				return;
			}
			const result = await player
				.chooseControl(list, "cancel2")
				.set("prompt", get.prompt("jlsg_shhs_yiji"))
				.set("prompt2", "你可以观看牌堆顶的四张牌或手牌最多角色的手牌，然后可以将其中至多三张牌交给一名角色。")
				.set("ai", () => get.event().choice)
				.set("choice", get.info("jlsg_shhs_yiji").aiSourceChoice(player, list, targets, cardPileLength))
				.forResult();
			event.result = {
				bool: result?.control && result.control != "cancel2",
				cost_data: { control: result.control },
			};
			if (result?.control == "角色") {
				const result = await player
					.chooseTarget("遗计：请选择要观看手牌的角色", true)
					.set("filterTarget", (_, player, target) => target.countCards("h") && target.isMaxHandcard())
					.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt") + lib.jlsg.ai.aiCardsValue(target.getCards("h"), get.player()) * 0.1)
					.forResult();
				if (!result?.bool || !result.targets?.length) {
					event.result.bool = false;
					return;
				}
				event.result.targets = result.targets;
			}
		},
		async content(event, trigger, player) {
			const { control } = event.cost_data;
			const preTarget = event.targets?.[0];
			if (control == "牌堆") {
				const cards = get.cards(4, true);
				if (!cards?.length) {
					return;
				}
				await player.viewCards("牌堆顶的牌", cards);
				const result = await player
					.chooseButton(["遗计", "请选择要分配的牌", cards], [1, 3])
					.set("ai", ({ link }) => get.value(link, get.player()) + (get.player().isDamaged() && link.name == "tao" ? 4 : 0))
					.forResult();
				event.cards = result?.bool ? result.links : [];
			} else {
				if (preTarget != player) {
					await player.viewHandcards(preTarget);
					const result = await player
						.choosePlayerCard(preTarget, "h", [1, 3], "visible")
						.set("ai", ({ link }) => {
							const { player, target } = get.event();
							if (get.attitude(player, target) > 0) {
								return 8 - get.value(link, target);
							}
							return get.value(link, target);
						})
						.forResult();
					event.cards = result?.bool ? result.links : [];
				} else {
					const result = await player
						.chooseCard("h", [1, 3])
						.set(
							"hasFriend",
							game.hasPlayer(current => current != player && get.attitude(player, current) > 1)
						)
						.set("ai", card => {
							const { player, hasFriend } = get.event();
							if (!hasFriend) {
								return 0;
							}
							return player.getUseValue(card, false, false) - get.value(card, player) + 1;
						})
						.forResult();
					event.cards = result.bool ? result.cards : [];
				}
			}
			if (!event.cards?.length) {
				return;
			}
			const result = await player
				.chooseTarget()
				.set("createDialog", ["###遗计###请选择要获得牌的角色", event.cards])
				.set("filterTarget", (_, player, target) => target != get.event().preTarget)
				.set("ai", target => {
					const { cards, player } = get.event(),
						jlsgAi = lib.jlsg.ai;
					if (jlsgAi.aiAttitude(player, target) <= 0) {
						return -10;
					}
					return jlsgAi.aiSupportScore(player, target, "draw", cards.length) + jlsgAi.aiCardsValue(cards, target) * 0.1 + (target === player && jlsgAi.aiNeedDefend(player) ? 3 : 0);
				})
				.set("cards", event.cards)
				.set("preTarget", preTarget)
				.forResult();
			if (result?.bool && result.targets?.length) {
				const [target] = result.targets;
				if (preTarget) {
					await target.gain(preTarget, event.cards, "giveAuto", "log");
				} else {
					await game.cardsGotoOrdering(event.cards);
					await target.gain(event.cards, "draw2", "log");
					game.updateRoundNumber();
				}
			}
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
						let num = 1;
						if (get.attitude(player, target) > 0) {
							if (player.needsToDiscard()) {
								num = 0.7;
							} else {
								num = 0.5;
							}
						}
						if (target.hp >= 4) {
							return [1, num * 2];
						}
						if (target.hp == 3) {
							return [1, num * 1.5];
						}
						if (target.hp == 2) {
							return [1, num * 0.5];
						}
					}
				},
			},
		},
	},
	jlsg_lhsh_dade: {
		audio: "ext:极略/audio/skill:3",
		enable: "phaseUse",
		filter(event, player) {
			if (player.getStorage("jlsg_lhsh_dade_mark", false)) {
				return player.countCards("h");
			}
			return true;
		},
		selectCard() {
			const player = get.player();
			return player.getStorage("jlsg_lhsh_dade_mark", false) ? [1, 1] : [0, 0];
		},
		filterCard(card, player) {
			return player.getStorage("jlsg_lhsh_dade_mark", false) ? true : false;
		},
		check(card) {
			const player = get.owner(card),
				jlsgAi = lib.jlsg.ai;
			if (player.getStorage("jlsg_lhsh_dade_mark", false)) {
				return player.getUseValue(card, true, false) + jlsgAi.aiSelfDiscardScore(card, player) * 0.3;
			}
			if (player.hp == player.maxHp || player.countCards("h") <= 1) {
				return jlsgAi.aiSpendCardScore(card, player) + (player.countCards("h") > player.hp ? 1 : 0);
			}
			return jlsgAi.aiSpendCardScore(card, player) + 1;
		},
		selectTarget: [1, 1],
		filterTarget(card, player, target) {
			if (player.getStorage("jlsg_lhsh_dade_mark", false)) {
				return target != player;
			}
			return true;
		},
		prompt(event) {
			event = event || get.event();
			const player = event.player;
			if (player.countSkill("jlsg_lhsh_dade") < 2) {
				return "你可以令一名角色从你拥有的蜀势力武将中发现一个技能，然后你回复1点体力";
			} else if (!player.getStorage("jlsg_lhsh_dade_mark", false)) {
				return "你可以令一名角色展示并获得牌堆顶牌，然后你可以视为使用此牌（无距离和次数限制）";
			}
			return "你可以将一张手牌交给其他角色，然后你可以视为使用此牌（无距离和次数限制）";
		},
		lose: false,
		discard: false,
		async content(event, _, player) {
			const func = get.info(event.name).func;
			if (player.getStorage("jlsg_lhsh_dade_mark", false)) {
				await func[2](event, null, player);
			} else {
				const num = player.countSkill("jlsg_lhsh_dade");
				if (num <= 2) {
					await func[0](event, null, player);
				} else if (!player.getStorage("jlsg_lhsh_dade_mark", false)) {
					await func[1](event, null, player);
				}
			}
		},
		get characterInfo() {
			const result = lib.jlsg.characterList
				.filter(name => get.character(name, 1) == "shu")
				.reduce((list, name) => {
					const skills = get.character(name).skills;
					if (!skills.length) {
						return list;
					}
					list[name] = skills;
					return list;
				}, {});
			delete this.characterInfo;
			this.characterInfo = result;
			return result;
		},
		func: [
			async function (event, _, player) {
				const {
						targets: [target],
					} = event,
					map = {},
					characterInfo = get.info(event.name).characterInfo;
				const characterList = Object.keys(characterInfo)
					.filter(name => !game.hasPlayer(current => get.nameList(current).includes(name)))
					.randomSort();
				for (let name of characterList) {
					const skills = characterInfo[name].filter(skill => !lib.jlsg.skillDisabled(skill, target));
					if (skills.length) {
						map[name] = skills.randomGet();
					}
					if (Object.values(map).length >= 3) {
						break;
					}
				}
				const info = Object.entries(map).map(i => i.reverse());
				if (info.length) {
					const result = await target
						.chooseButton(["请选择获得一个技能", [info, "skill"]], true)
						.set("ai", ({ link }) => lib.jlsg.ai.aiSkillValue(link, get.event().player))
						.forResult();
					if (result?.bool && result?.links?.length) {
						await target.addSkills(result.links);
						await player.recover(1);
					}
				}
			},
			async function (event, _, player) {
				const {
						targets: [target],
					} = event,
					phaseUse = event.getParent("phaseUse");
				let [card] = get.cards(1, true);
				const next = target.showCards([card], `${get.translation(target)}【大德】展示的牌`);
				await next;
				await target.gain(card, "gain2");
				const vcard = get.autoViewAs(card, []);
				if (player.hasUseTarget(vcard, false, false)) {
					await player.chooseUseTarget(vcard, false, "nodistance");
				}
				function getStr(card) {
					let name = card.name,
						nature = get.nature(card);
					if (nature) {
						return `${nature}_${name}`;
					}
					return name;
				}
				let cardname = getStr(card);
				const check = game.hasGlobalHistory("everything", evt => {
					if (evt.name != "showCards" || evt == next) {
						return false;
					} else if (evt.getParent().name != "jlsg_lhsh_dade" || evt.getParent("phaseUse") != phaseUse) {
						return false;
					}
					let str = getStr(evt.cards[0]);
					return str == cardname;
				});
				if (check) {
					player.addTempSkill(`${event.name}_mark`, { player: "phaseUseEnd" });
				}
			},
			async function (event, _, player) {
				const {
					targets: [target],
					cards: [card],
				} = event;
				await player.give(card, target);
				const vcard = get.autoViewAs(card, []);
				if (player.hasUseTarget(vcard, false, false)) {
					await player.chooseUseTarget(vcard, false, "nodistance");
				}
			},
		],
		subSkill: {
			mark: {
				charlotte: true,
				init: (player, skill) => player.setStorage(skill, true, true),
				onremove: true,
			},
		},
		ai: {
			order(item, player) {
				const jlsgAi = lib.jlsg.ai;
				if (!player.getStorage("jlsg_lhsh_dade_mark", false)) {
					return jlsgAi.aiPhaseOrder(player, "support") + 14;
				}
				if (player.hp < player.maxHp && player.storage.rende < 2 && player.countCards("h") > 1) {
					return jlsgAi.aiPhaseOrder(player, "support") + 4;
				}
				return jlsgAi.aiPhaseOrder(player, "neutral");
			},
			result: {
				player(player) {
					const jlsgAi = lib.jlsg.ai;
					if (!player.getStorage("jlsg_lhsh_dade_mark", false)) {
						return 1 + jlsgAi.aiAidScore(player, player, "recover") * 0.3;
					}
					return -0.5 + (jlsgAi.aiNeedDefend(player) ? 0.5 : 0);
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					if (!player.getStorage("jlsg_lhsh_dade_mark", false)) {
						return jlsgAi.aiTargetScore(player, target, "support") / 3;
					}
					if (target.hasSkillTag("nogain")) {
						return 0;
					}
					if (ui.selected.cards.length && ui.selected.cards[0].name == "du") {
						return target.hasSkillTag("nodu") ? 0 : -10;
					}
					if (target.hasJudge("lebu")) {
						return 0;
					}
					return Math.max(0.5, jlsgAi.aiTargetScore(player, target, "support") / 3 + (5 - target.countCards("h")) * 0.2);
				},
			},
		},
	},
	jlsg_dmtt_shichou: {
		audio: "ext:极略/audio/skill:3",
		trigger: {
			player: ["damageEnd", "loseHpAfter", "loseAfter"],
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			const source = get.info("jlsg_dmtt_shichou").getSource(event, player);
			if (!source?.isIn() || source == player) {
				return false;
			}
			if (["damage", "loseHp"].includes(event.name)) {
				return event.num > 0;
			}
			return true;
		},
		getSource(event, player) {
			if (event.name == "damage") {
				return event.source;
			} else if (event.name == "loseHp") {
				const source = event.getParent()?.player;
				return source;
			} else if (event.type != "discard" || !event.getl(player)?.cards2?.length) {
				return null;
			}
			return event.name == "loseAsync" ? event.getParent()?.player : event.discarder;
		},
		getMaxNum(event, player, source) {
			if (["damage", "loseHp"].includes(event.name)) {
				return source.getHp();
			}
			return source.countDiscardableCards(source, "he");
		},
		logTarget(event, player) {
			const { getSource } = get.info("jlsg_dmtt_shichou");
			return getSource(event, player);
		},
		prompt(event, player) {
			const source = get.info("jlsg_dmtt_shichou").getSource(event, player);
			return `誓仇：是否对${get.translation(source)}展开报复？`;
		},
		prompt2(event, player) {
			const { getSource, getMaxNum } = get.info("jlsg_dmtt_shichou");
			const source = getSource(event, player);
			const num = getMaxNum(event, player, source);
			let str = `令其`;
			if (event.name == "damage") {
				str += `受到${num}点${event.nature ? `(${get.translation(event.nature)})` : ""}伤害`;
			} else if (event.name == "loseHp") {
				str += `失去${num}点体力`;
			} else {
				str += `弃置${num}张牌`;
			}
			return str;
		},
		/** 誓仇报复收益：伤害型以斩杀与威胁为主，弃牌型以资源破坏为主 */
		aiRetaliateScore(event, player) {
			const info = get.info("jlsg_dmtt_shichou"),
				jlsgAi = lib.jlsg.ai,
				source = info.getSource(event, player),
				num = info.getMaxNum(event, player, source);
			if (!source?.isIn() || num <= 0 || jlsgAi.aiAttitude(player, source) > 0) {
				return 0;
			}
			let gain;
			if (event.name == "damage") {
				gain = jlsgAi.aiDamageScore(player, source, num, event.nature) + (jlsgAi.aiLethal(source, num) ? 5 : 0);
			} else if (event.name == "loseHp") {
				gain = jlsgAi.aiSupportScore(player, source, "loseHp", num) + (jlsgAi.aiLethal(source, num) ? 5 : 0);
			} else {
				gain = jlsgAi.aiCardsValue(source.getCards("he"), player) * Math.min(0.5, num * 0.15) + jlsgAi.aiTargetScore(player, source, "disrupt") * 0.3;
			}
			return gain - (jlsgAi.aiNeedDefend(player) ? 1.5 : 0);
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiShouldTrigger(player, get.info("jlsg_dmtt_shichou").aiRetaliateScore(event, player), 0, { threshold: 0.5, attackBonus: 0.5 });
		},
		async content(event, trigger, player) {
			const { getSource, getMaxNum } = get.info("jlsg_dmtt_shichou");
			const source = getSource(trigger, player);
			const num = getMaxNum(trigger, player, source);
			event.num = num;
			if (trigger.name == "damage") {
				await source.damage({ num, nature: trigger.nature });
			} else if (trigger.name == "loseHp") {
				await source.loseHp(num);
			} else {
				await source.chooseToDiscard({
					position: "he",
					selectCard: [num, num],
					forced: true,
				});
			}
		},
		group: ["jlsg_dmtt_shichou_dying", "jlsg_dmtt_shichou_phaseZhunbei"],
		subSkill: {
			dying: {
				audio: "jlsg_dmtt_shichou",
				trigger: { global: "dying" },
				filter(event, player) {
					const evt = event.getParent(2);
					return evt.name == "jlsg_dmtt_shichou" && evt.num > 0;
				},
				forced: true,
				async content(event, trigger, player) {
					const evt = trigger.getParent(2);
					await player.draw({ num: evt.num });
				},
			},
			phaseZhunbei: {
				audio: "jlsg_dmtt_shichou",
				trigger: { global: "phaseZhunbeiBegin" },
				filter(event, player) {
					return event.player != player;
				},
				logTarget: "player",
				prompt2(event, player) {
					return `令其视为对你使用随机基本牌或非延时锦囊牌`;
				},
				check(event, player) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiAttitude(player, event.player) < 0 && !jlsgAi.aiNeedDefend(player) && player.getHp() > 2;
				},
				async content(event, trigger, player) {
					const vcards = get.inpileVCardList(([type, _, name, nature]) => {
						if (!["basic", "trick"].includes(type)) {
							return false;
						}
						const vcard = get.autoViewAs({ name, nature }, []);
						return trigger.player.canUse(vcard, player, false, false);
					});
					if (vcards.length) {
						let [type, _, name, nature] = vcards.randomGet();
						await trigger.player.useCard({ name, nature }, player, false);
					}
				},
			},
		},
	},
	jlsg_zyzh_xingzhan: {
		audio: "ext:极略/audio/skill:2",
		hiddenCard(player, name) {
			return true;
		},
		enable: ["chooseToUse", "chooseToRespond"],
		trigger: {
			global: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			if (event.name !== "phaseZhunbei" && event.responded) {
				return false;
			}
			const evt = event.type === "wuxie" ? event.getParent() : event;
			if (evt.jlsg_zyzh_xingzhan?.includes(player)) {
				return false;
			}
			return ui.cardPile.hasChildNodes() !== false;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseBool(`###${get.prompt("jlsg_zyzh_xingzhan")}###观看牌堆顶的五张牌，然后可以使用其中一张牌`)
				.set("choice", true)
				.set("ai", (event, player) => lib.jlsg.ai.aiSupportScore(player, player, "draw", 1) > 0 || !!event.getParent()?.dying)
				.forResult();
		},
		async content(event, trigger, player) {
			//寻找触发技能的接节点并标记
			const evt = trigger?.name == "phaseZhunbei" ? trigger : event.getParent(2);
			evt[event.name] ??= [];
			evt[event.name].add(player);

			const cards = get.cards(5);
			if (!cards.length) {
				game.log("牌堆没有牌");
				evt.redo();
				return;
			}
			await game.cardsGotoOrdering(cards);
			//触发节点不为“准备阶段”时，寻找filterCard和实际节点
			let filterCard, filterCardEvent;
			if (evt.name === "_wuxie") {
				let evtx = evt.childEvents.findLast(evtxx => evtxx.name === "chooseToUse" && evtxx.player === player);
				if (evtx) {
					filterCard = evtx.filterCard;
					filterCardEvent = evtx;
				}
				if (!filterCard) {
					filterCard = function (card, player, event) {
						return card.name === "wuxie";
					};
				}
			} else if (evt.name !== "phaseZhunbei") {
				filterCard = evt.filterCard;
				filterCardEvent = evt;
			}
			//将节点上的属性全部复制一份
			let args = {};
			if (!_status.emptyEvent) {
				let next = game.createEvent("empty", false).setContent(async () => {});
				await next;
				_status.emptyEvent = next;
				game.broadcastAll(function (info) {
					_status.emptyEvent = info;
				}, _status.emptyEvent);
			}
			if (evt.name !== "phaseZhunbei" && filterCardEvent) {
				args = { ...filterCardEvent };
				args.originName = args.name;
				delete args.name;
				delete args.dialog;
				for (let i in { ..._status.emptyEvent }) {
					delete args[i];
				}
				for (let i in args) {
					if (args[i] === undefined) {
						delete args[i];
					}
				}
				//重新game.check()
				delete args.fakeforce;
				delete args._checked;
			}
			let args2 = get.copy(args);
			delete args2.selectCard;
			delete args2.filterCard;
			delete args2.selectTarget;
			delete args2.filterTarget;
			//选择牌
			const result = await player
				.chooseButton({
					...args2,
					createDialog: [`星占：选择一张牌${trigger?.name === "chooseToRespond" ? "打出" : "使用"}`, cards],
					filterButton(button, player) {
						const event = get.event();
						if (event.getParent().triggername === "phaseZhunbeiBegin") {
							return event.player.getUseValue(get.autoViewAs(button.link), null, false);
						}
						return event.filterCardx(button.link, player, event.filterCardEvent);
					},
					ai(button) {
						const event = get.event();
						if (event.getParent().triggername === "phaseZhunbeiBegin") {
							return event.player.getUseValue(get.autoViewAs(button.link), null, false);
						}
						const trigger = event.filterCardEvent;
						const ai = trigger?.ai1 || trigger?.ai;
						if (ai) {
							return ai(button.link, event.player, trigger);
						} else if (event.getParent(3).name === "chooseToRespond") {
							return 1;
						}
						return 0;
					},
				})
				.set("filterCardx", args.filterCard)
				.set("filterCardEvent", filterCardEvent)
				.forResult();
			//把牌塞回牌堆
			if (cards.length) {
				cards.reverse();
				await game.cardsGotoPile(cards, "insert");
				game.addCardKnower(cards, player);
			}
			if (!result?.bool || !result.links?.length) {
				if (evt.name !== "phaseZhunbei") {
					evt.goto(0);
				}
				return;
			}
			const card = result.links?.[0];
			const vcard = get.autoViewAs(card);
			vcard.storage[event.name] = true;
			if (evt.name !== "phaseZhunbei") {
				//非无懈使用牌
				if (evt.name === "chooseToUse") {
					//寻找该selectTarget(range)和filterTarget
					const info = get.info(card),
						range = args.selectTarget || lib.filter.selectTarget(card, player);
					let bool = false,
						targets;
					//无目标
					if (info.notarget) {
						bool = true;
						targets = [];
					}
					//对自己使用
					else if (info.toself) {
						bool = true;
						targets = [player];
					}
					//全选
					else if (range[1] === -1) {
						bool = true;
						const temp = get.event();
						try {
							_status.event = filterCardEvent;
							targets = game.filterPlayer(current => args.filterTarget(vcard, player, current));
						} finally {
							_status.event = temp;
						}
					}
					//可自由选择
					else if (range[1] !== -1) {
						delete args.selectCard;
						delete args.filterCard;
						const next = player
							.chooseTarget({
								...args,
								prompt: `选择${get.translation(vcard)}的目标`,
								prompt2: args.prompt + (args.prompt2 || ""),
								selectTarget: range,
								filterTarget(card, player, target) {
									const event = get.event();
									if (event.filterCardEvent) {
										return event.filterTargetx(card, player, target);
									}
									return player.canUse(card, target);
								},
								complexTarget: Boolean(args.complexTarget) || Boolean(info.complexTarget),
								complexSelect: Boolean(args.complexSelect) || Boolean(info.complexSelect),
								ai(target) {
									const { _get_card: card, player } = get.event();
									const info = get.info(card);
									if (info.singleCard && info.filterAddedTarget && ui.selected.targets.length) {
										get.event().preTarget = ui.selected.targets[0];
										let num = get.effect(target, card, player, player);
										delete get.event().preTarget;
										return num;
									}
									return get.effect_use(target, card, player, player);
								},
								forced: true,
							})
							.set("_get_card", vcard)
							.set("filterTargetx", args.filterTarget)
							.set("filterCardEvent", filterCardEvent);
						if (info.targetprompt) {
							next.set("targetprompt", info.targetprompt);
						}
						const result2 = await next.forResult();
						if (result2?.bool && result2.targets?.length) {
							bool = true;
							targets = result2.targets;
						}
					}
					evt.result = {
						bool,
						card: vcard,
						cards: [card],
						targets,
						_apply_args: {
							addCount: false,
						},
					};
				}
				//打出和无懈部分
				else {
					let key;
					if (evt.name === "_wuxie") {
						key = "wuxieresult2";
					} else {
						key = "result";
					}
					delete evt[key].used;
					delete evt[key].skill;
					evt[key].card = vcard;
					evt[key].cards = [card];
				}
				evt.redo();
				return;
			} else {
				await player.chooseUseTarget({ card: vcard, cards: [card], forced: true, addCount: false });
			}
		},
		group: ["jlsg_zyzh_xingzhan_followUp"],
		subSkill: {
			/*
			ban: {
				charlotte: true,
				trigger: {
					global: ["useCardAfter", "useSkillAfter", "phaseAfter"],
				},
				filter(event) {
					if (event.name === "useCard") {
						return !event.card.storage?.["jlsg_zyzh_xingzhan"];
					}
					return event.skill !== "jlsg_zyzh_xingzhan";
				},
				silent: true,
				async content(event, trigger, player) {
					player.removeSkill(event.name);
				},
			},
			*/
			followUp: {
				audio: "jlsg_zyzh_xingzhan",
				usable: 1,
				trigger: {
					player: ["useCardAfter", "respondAfter"],
				},
				filter(event, player) {
					return event.card.storage?.["jlsg_zyzh_xingzhan"];
				},
				check(event, player) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiSupportScore(player, player, "draw", 4) > 0 && jlsgAi.aiShouldTrigger(player, jlsgAi.aiSupportScore(player, player, "draw", 4), 0, { threshold: 0.5 });
				},
				prompt: "星占：是否摸四张牌？",
				prompt2: "然后可以将任意张手牌置于牌堆顶或牌堆底",
				async content(event, trigger, player) {
					await player.draw(4);
					if (!player.hasCards("h")) {
						return;
					}
					const next = player.chooseToMove({
						prompt: "星占：点击或拖动将任意张手牌置于牌堆顶或牌堆底",
						list: [["手牌", player.getCards("h")], ["牌堆顶"], ["牌堆底"]],
						processAI(list) {
							const hs = list[0][1];
							const player = get.player();
							let target = _status.currentPhase || player;
							const name = (function () {
								const list = lib.phaseName;
								for (let i of list) {
									if (get.event().getParent(i, true, true)?.name === i) {
										return i;
									}
								}
								return null;
							})();
							const countWuxie = current => {
								let num = current.getKnownCards(player, card => get.name(card, current) === "wuxie");
								if (num && current !== player) {
									return num;
								}
								const skills = current.getSkills("invisible").concat(lib.skill.global);
								game.expandSkills(skills);
								for (const skill of skills) {
									const ifo = get.info(skill);
									if (!ifo) {
										continue;
									}
									if (ifo.viewAs && typeof ifo.viewAs != "function" && ifo.viewAs.name == "wuxie") {
										if (!ifo.viewAsFilter || ifo.viewAsFilter(current)) {
											num++;
											break;
										}
									} else {
										const hiddenCard = ifo.hiddenCard;
										if (typeof hiddenCard == "function" && hiddenCard(current, "wuxie")) {
											num++;
											break;
										}
									}
								}
								return num;
							};
							const top = [],
								bottom = hs.filter(card => get.value(card, player) < 0);
							hs.removeArray(bottom);
							switch (name) {
								case "phaseJieshu":
									target = target.next;
								// [falls through]
								case "phaseZhunbei": {
									const att = get.sgn(get.attitude(player, target));
									const judges = target.getCards("j");
									let needs = 0;
									let wuxie = countWuxie(target);
									for (let i = Math.min(hs.length, judges.length) - 1; i >= 0; i--) {
										const j = judges[i];
										const cardj = j.viewAs ? { name: j.viewAs, cards: j.cards || [j] } : j;
										if (wuxie > 0 && get.effect(target, cardj, target, target) < 0) {
											wuxie--;
											continue;
										}
										const judge = get.judge(cardj);
										hs.sort((a, b) => (judge(b) - judge(a)) * att);
										if (judge(hs[0]) * att < 0) {
											needs++;
											continue;
										} else {
											top.unshift(hs.shift());
										}
									}
									if (needs > 0 && needs >= judges.length) {
										return [hs, top, bottom];
									}
									hs.sort((a, b) => (get.value(b, target) - get.value(a, target)) * att);
									while (needs--) {
										top.unshift(hs.shift());
									}
									while (hs.length) {
										if (get.value(hs[0], target) > 6 == att > 0) {
											top.push(hs.shift());
										} else {
											break;
										}
									}
									return [hs, top, bottom];
								}
								default:
									hs.sort((a, b) => get.value(b, target) - get.value(a, target));
									while (hs.length) {
										if (get.value(hs[0], target) > 6) {
											top.push(hs.shift());
										} else {
											break;
										}
									}
									return [hs, top, bottom];
							}
						},
					});
					const result = await next.forResult();
					if (!result?.bool) {
						return;
					}
					const top = result.moved?.[1] || [];
					const bottom = result.moved?.[2] || [];
					if (!top.length && !bottom.length) {
						return;
					}
					await game.loseAsync({ player, top, bottom }).setContent(async (event, trigger, player) => {
						const { top, bottom } = event;
						top.reverse();
						event.cards = top.concat(bottom);
						player.$throw(event.cards.length, 500);
						await player
							.lose({
								cards: event.cards,
								position: ui.cardPile,
								insert_index(event, card) {
									if (event.top_cards.includes(card)) {
										return ui.cardPile.firstChild;
									}
									return null;
								},
							})
							.set("top_cards", top)
							.set("getlx", false);
						game.addCardKnower(event.cards, player);
						player.popup(`${get.cnNumber(top.length)}上${get.cnNumber(bottom.length)}下`);
						game.log(player, `将${get.cnNumber(top.length)}张牌置于牌堆顶，${get.cnNumber(bottom.length)}张牌置于牌堆底`);
						await game.delayx();
					});
				},
			},
		},
		ai: {
			fireAttack: true,
			respondSha: true,
			respondShan: true,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 7;
			},
			result: {
				player(player) {
					const evt = get.event();
					if (evt.dying) {
						return Math.max(1, lib.jlsg.ai.aiSaveScore(player, evt.dying, evt.source));
					}
					return 1;
				},
			},
		},
	},
	jlsg_zyzh_kongcheng: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			target: "useCardToTargeted",
		},
		filter(event, player) {
			if (player.hasCards("h") || event.player == player) {
				return false;
			}
			if (event.card.name != "sha" && get.type2(event.card) != "trick") {
				return false;
			}
			return player.hasRoundHistory("useCard", evt => evt.card?.name == event.card.name);
		},
		forced: true,
		async content(event, trigger, player) {
			trigger.getParent().excluded.add(player);
			game.log(trigger.card, "对", player, "无效");
		},
		group: "jlsg_zyzh_kongcheng_damage",
		subSkill: {
			damage: {
				audio: "jlsg_zyzh_kongcheng",
				trigger: {
					player: "damageBegin4",
				},
				filter(event, player) {
					return event.source && event.source != player && event.num > 0 && player.hasDiscardableCards(player, "h");
				},
				logTarget: "source",
				prompt2(event, player) {
					const num = player.countCards("h");
					let str = `弃置所有手牌（${get.cnNumber(num)}张）并防止此伤害`;
					if (event.source?.isIn()) {
						str += `然后令${get.translation(event.source)}随机弃置${get.cnNumber(num)}张牌`;
					}
					return str;
				},
				/** 空城弃手防伤：比较防伤收益、反弃收益与手牌损失 */
				aiPreventScore(event, player) {
					const jlsgAi = lib.jlsg.ai,
						hs = player.getCards("h"),
						source = event.source;
					if (event.num >= player.hp) {
						return Infinity;
					}
					const prevent = -jlsgAi.aiDamageScore(player, player, event.num);
					const counter = source?.isIn() ? jlsgAi.aiCardsValue(source.getCards("he"), player) * Math.min(0.4, hs.length * 0.1) : 0;
					return prevent + counter - jlsgAi.aiCardsValue(hs, player) * 0.6;
				},
				check(event, player) {
					return get.info("jlsg_zyzh_kongcheng_damage").aiPreventScore(event, player) > 0;
				},
				async content(event, trigger, player) {
					const source = trigger.source;
					const cards = player.getCards("h");
					const result = await player.modedDiscard({ cards }).forResult();
					if (result?.bool && result.cards?.length) {
						event.num = result.cards?.length;
						trigger.cancel();
						if (source?.isIn() && event.num > 0 && source.hasDiscardableCards(source, "he")) {
							await source.randomDiscard({ num: event.num, position: "he" });
						}
					}
				},
			},
		},
	},
};

export default skills;
