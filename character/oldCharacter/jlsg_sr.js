import { lib, game, ui, get, ai, _status } from "../../../../noname.js";
export default {
	jlsgsr_diaochan: {
		1: {
			skill: {
				jlsg_lijian: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					inherit: "lijian",
				},
				jlsg_manwu: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return game.hasPlayer(current => {
							if (!current.hasSex("male") || current == player) {
								return false;
							}
							return current.countCards("h");
						});
					},
					filterTarget(card, player, target) {
						if (!target.hasSex("male") || target == player) {
							return false;
						}
						return target.countCards("h");
					},
					async content(event, trigger, player) {
						const {
							targets: [target],
						} = event;
						const result = await player
							.choosePlayerCard(target, "h", true, "曼舞")
							.set("prompt2", `请选择${get.translation(target)}要展示的一张手牌`)
							.set("ai", button => {
								const player = get.player(),
									target = get.event().target;
								if (event.visible || target.isUnderControl(true) || player.hasSkillTag("viewHandcard", null, target, true)) {
									const card = button.link;
									if (get.suit(card, target) == "diamond") {
										return get.effect(target, get.autoViewAs({ name: "lebu" }, [card]), target, player);
									}
									return get.value(card, player);
								}
								return get.event().getRand();
							})
							.forResult();
						if (!result?.bool || !result?.links?.length) {
							return;
						}
						const card = result.links[0];
						await player.showCards(card);
						if (get.suit(card, target) == "diamond") {
							if (target.canAddJudge({ name: "lebu", cards: [card] })) {
								await target.addJudge("lebu", [card]);
							}
						} else {
							if (lib.filter.canBeGained(card, player, target)) {
								await player.gain(card, target, "give").set("visible", true);
							}
						}
					},
					ai: {
						order: 9,
						result: {
							player: 1,
							target(target, player) {
								return get.effect(target, get.autoViewAs({ name: "lebu" }, "unsure"), target, target);
							},
						},
					},
				},
				jlsg_baiyue: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					trigger: { player: "phaseJieshuBegin" },
					filter(event, player) {
						return game.hasPlayer2(current => {
							if (current == player) {
								return false;
							}
							return current
								.getHistory("lose")
								.map(evt => evt.cards.filterInD("d"))
								.flat()
								.unique().length;
						});
					},
					async cost(event, trigger, player) {
						const cards = [];
						game.countPlayer2(current => {
							if (current == player) {
								return false;
							}
							let cardsx = current
								.getHistory("lose")
								.map(evt => evt.cards.filterInD("d"))
								.flat()
								.unique();
							cards.addArray(cardsx);
						});
						const result = await player
							.chooseCardButton("是否发动【拜月】？", cards)
							.set("ai", button => {
								return get.value(button.link, player);
							})
							.forResult();
						event.result = {
							bool: result?.bool,
							cards: result?.links || [],
						};
					},
					async content(event, trigger, player) {
						await player.gain(event.cards, "gain2");
					},
				},
			},
			translate: {
				jlsg_lijian: "离间",
				jlsg_lijian_info: "出牌阶段限一次，你可以弃一张牌并选择两名其他男性角色。若如此做，视为其中一名男性角色对另一名男性角色使用一张【决斗】(该【决斗】不可被【无懈可击】响应)。",
				jlsg_manwu_info: "出牌阶段限一次，你可以展示一名男性角色的一张手牌，若此牌为方片，将之置于该角色的判定区内，视为【乐不思蜀】；若不为方片，你获得之。",
				jlsg_baiyue_info: "结束阶段，你可以获得本回合其他角色进入弃牌堆的一张牌。",
			},
			info: ["female", "qun", 3, ["jlsg_lijian", "jlsg_manwu", "jlsg_baiyue"], ["name:null|null"]],
		},
	},
	jlsgsr_machao: {
		1: {
			skill: {
				jlsg_benxi: {
					audio: "ext:极略/audio/skill:1",
					shaRelated: true,
					srlose: true,
					trigger: { player: "shaBegin" },
					forced: true,
					logTarget: "target",
					async content(event, trigger, player) {
						const result = await trigger.target
							.chooseToDiscard("请弃置一张装备牌，否则不能使用闪抵消此杀", "he")
							.set("filterCard", (card, player) => get.type(card) == "equip")
							.set("ai", card => {
								const player = get.player();
								const num = player.countCards("h", card => {
									return player.canRespond(get.event().getParent("useCard"), card);
								});
								if (num == 0) {
									return 0;
								}
								return 8 - get.value(card);
							})
							.forResult();
						if (!result?.bool) {
							trigger.directHit = true;
						}
					},
					mod: {
						globalFrom(from, to, distance) {
							return distance - 1;
						},
					},
				},
				jlsg_yaozhan: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return game.hasPlayer(current => player.canCompare(current));
					},
					filterTarget(card, player, target) {
						return player.canCompare(target);
					},
					async content(event, trigger, player) {
						const {
							targets: [target],
						} = event;
						const result = await player.chooseToCompare(target).forResult();
						if (result.bool) {
							await player.draw("nodelay");
							const sha = get.autoViewAs({ name: "sha" }, []);
							if (player.canUse(sha, target, false)) {
								await player.useCard(sha, target, false);
							}
						} else {
							await target.chooseToUse((card, player) => get.name(card, player) == "sha", player);
						}
					},
					ai: {
						threaten: 1.3,
						order(name, player) {
							const cards = player.getCards("h");
							if (player.countCards("h", "sha") == 0) {
								return 1;
							}
							for (const card of cards) {
								if (card.name != "sha" && card.number > 11 && get.value(card) < 7) {
									return 9;
								}
							}
							return lib.card.sha.ai.order - 1;
						},
						result: {
							player(player) {
								if (player.countCards("h", "sha") > 0) {
									return 0.6;
								}
								const num = player.countCards("h");
								if (num > player.hp) {
									return 0;
								}
								if (num == 1) {
									return -2;
								}
								if (num == 2) {
									return -1;
								}
								return -0.7;
							},
							target(player, target) {
								const num = target.countCards("h");
								if (num == 1) {
									return -1;
								}
								if (num == 2) {
									return -0.7;
								}
								return -0.5;
							},
						},
					},
				},
			},
			translate: {
				jlsg_benxi_info: "锁定技，你计算与其他角色的距离时始终-1。你使用【杀】指定目标后，目标角色须弃置一张装备牌，否则此【杀】不可被【闪】响应。",
				jlsg_yaozhan_info: "出牌阶段限一次，你可以与一名其他角色拼点：若你赢，你摸一张牌并视为对其使用一张【杀】（此【杀】不计入每回合的使用限制）；若你没赢，该角色可以对你使用一张【杀】。",
			},
		},
	},
	jlsgsr_xuzhu: {
		1: {
			skill: {
				jlsg_aozhan: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					shaRelated: true,
					marktext: "战",
					intro: {
						markcount: "expansion",
						content: "expansion",
					},
					onremove(player, skill) {
						const cards = player.getExpansions(skill);
						if (cards.length) {
							player.loseToDiscardpile(cards);
						}
					},
					trigger: {
						player: "damageEnd",
						source: "damageSource",
					},
					filter(event, player) {
						if (event.num <= 0) {
							return false;
						}
						return event.card?.name == "sha" || event.card?.name == "juedou";
					},
					frequent: true,
					check() {
						return true;
					},
					async content(event, trigger, player) {
						const cards = get.cards(trigger.num);
						const next = player.addToExpansion(cards, "gain2");
						next.gaintag.add("jlsg_aozhan");
						await next;
					},
					group: ["jlsg_aozhan_use"],
					subSkill: {
						use: {
							audio: "jlsg_aozhan",
							enable: "phaseUse",
							usable: 1,
							filter(event, player) {
								return player.getExpansions("jlsg_aozhan").length;
							},
							async content(event, trigger, player) {
								const result = await player
									.chooseControl("收入手牌", "置入弃牌堆")
									.set("dialog", ["战", player.getExpansions("jlsg_aozhan")])
									.set("ai", function (event, player) {
										let value = 0,
											i;
										const cards = player.getExpansions("jlsg_aozhan");
										for (i = 0; i < cards.length; i++) {
											value += get.value(cards[i]);
											if (player.getHp() <= 2 && get.tag(cards[i], "save")) {
												value += get.value(cards[i]);
											}
										}
										value /= player.getExpansions("jlsg_aozhan").length;
										if (value > 4) {
											return "收入手牌";
										}
										return "置入弃牌堆";
									})
									.forResult();
								const cards = player.getExpansions("jlsg_aozhan");
								if (result.control == "置入弃牌堆") {
									await player.loseToDiscardpile(cards);
									await player.draw(cards.length);
								} else {
									await player.gain(cards, "log", "gain2");
								}
							},
							ai: {
								order: 1,
								result: {
									player(player) {
										if (player.getExpansions("jlsg_aozhan").length >= 2) {
											return 1;
										}
										if (player.hp + player.countCards("h") <= 3) {
											return 0.5;
										}
										return 0;
									},
								},
							},
						},
					},
				},
				jlsg_huxiao: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					shaRelated: true,
					trigger: {
						source: "damageBegin1",
					},
					filter(event, player) {
						return !player.isTurnedOver() && player.isPhaseUsing(true) && event.card?.name == "sha";
					},
					check(event, player) {
						if (!event.player) {
							return -1;
						}
						if (get.attitude(player, event.player) > 0) {
							return false;
						}
						if (event.player.hasSkillTag("filterDamage")) {
							return false;
						}
						if (
							event.player.hasSkillTag("filterDamage", null, {
								player: player,
								card: event.card,
							})
						) {
							return -10;
						}
						const e2 = event.player.getVEquips("equip2");
						if (e2) {
							if (e2.some(card => card.name == "tengjia")) {
								if (game.hasNature(event, "fire")) {
									return 10;
								}
							}
						}
						if (event.player.hasSkill("kuangfeng2") && game.hasNature(event, "fire")) {
							return 10;
						}
						return get.damageEffect(event.player, player, player, get.nature(event));
					},
					async content(event, trigger, player) {
						trigger.num++;
						await player.draw();
						player
							.when({ player: "useCardAfter" })
							.filter(evt => evt.card == trigger.card)
							.then(async (event, trigger, player) => {
								const evt = trigger.getParent("phaseUse", true);
								if (evt?.name == "phaseUse") {
									evt.skipped = true;
								}
								const evtx = trigger.getParent("phase", true);
								if (evtx?.name == "phase") {
									evtx.finish();
								}
								await player.turnOver();
							});
					},
				},
			},
			translate: {
				jlsg_aozhan: "鏖战",
				jlsg_aozhan_info: "每当你因【杀】或【决斗】造成或受到1点伤害后，你可将牌堆顶的一张牌置于你的武将牌上，称为「战」。出牌阶段限一次，你可以选择一项：1、将所有「战」收入手牌。2、弃置所有「战」，然后摸等量的牌。",
				jlsg_huxiao: "虎啸",
				jlsg_huxiao_info: "出牌阶段，当你使用【杀】造成伤害时，若你的武将牌正面向上，你可以令此伤害+1并摸一张牌。若如此做，则此【杀】结算完毕后，将你的武将牌翻面并结束当前回合。",
			},
		},
	},
	jlsgsr_sunshangxiang: {
		1: {
			skill: {
				jlsg_yinmeng: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					enable: "phaseUse",
					filter(event, player) {
						return player.countCards("h") && player.getStorage("jlsg_yinmeng_used", 0) < Math.max(1, player.getDamagedHp());
					},
					filterTarget(card, player, target) {
						return target.hasSex("male") && target.countCards("h") && player != target;
					},
					async content(event, trigger, player) {
						player.addTempSkill("jlsg_yinmeng_used", { player: "phaseUseAfter" });
						player.storage.jlsg_yinmeng_used++;
						player.markSkill("jlsg_yinmeng_used");
						const {
							targets: [target],
						} = event;
						const result1 = await player
							.choosePlayerCard(target, "h", true, "姻盟")
							.set("prompt2", `请选择${get.translation(target)}要展示的一张手牌`)
							.set("ai", button => {
								const player = get.player(),
									target = get.event().target;
								const card = button.link;
								if (event.visible || target.isUnderControl(true) || player.hasSkillTag("viewHandcard", null, target, true)) {
									const type = get.type2(card, target);
									if (get.attitude(player, target) > 0) {
										if (player.countCards("h", card => get.type2(card) == type)) {
											return 15;
										}
										return get.value(card);
									} else {
										if (!player.countCards("h", card => get.type2(card) == type)) {
											return get.value(card);
										}
									}
								}
								return get.event().getRand(card.cardid);
							})
							.forResult();
						if (!result1?.bool || !result1?.links?.length) {
							return;
						}
						const card1 = result1.links[0];
						await player.showCards(card1);
						const result2 = await player
							.chooseCard(get.translation(target) + "展示的牌是" + get.translation(card1) + "，请选择你展示的牌", true)
							.set("card1", card1)
							.set("ai", function (card) {
								const player = get.player(),
									target = get.event().parent.targets[0],
									card1 = get.event().card1;
								if (get.attitude(player, target) > 0) {
									return get.type2(card1, target) == get.type2(card, player);
								}
								return get.type2(card1, target) != get.type2(card, player);
							})
							.forResult();
						if (!result2?.bool || !result2?.cards?.length) {
							return;
						}
						const card2 = result2.cards[0];
						await player.showCards(card2);
						if (get.type2(card1, target) == get.type2(card2, player)) {
							await game.asyncDraw([player, target]);
						} else {
							if (lib.filter.canBeDiscarded(card1, player, target)) {
								await target.discard(card1).set("discarder", player);
							}
						}
					},
					subSkill: {
						used: {
							init(player, skill) {
								player.setStorage(skill, 0, true);
							},
							onremove: true,
							mark: true,
							intro: {
								content(storage, player) {
									return `本回合已发动${get.cnNumber(storage)}次`;
								},
							},
						},
					},
					ai: {
						order: 4,
						result: {
							player: 0.5,
							target(player, target) {
								let suits = player.getCards("h").map(card => get.type2(card));
								let num = new Set(suits).size;
								let m = num / 3;
								if (get.attitude(player, target) > 0 && Math.random() < m) {
									return 1;
								} else if (get.attitude(player, target) < 0 && Math.random() < m) {
									return -1;
								}
								return 0;
							},
						},
					},
				},
				jlsg_xianger: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						global: "phaseBegin",
					},
					filter(event, player) {
						if (!event.player.hasSex("male") || event.player == player) {
							return false;
						}
						if (event.player.hasStorage("jlsg_xianger2", player)) {
							return false;
						}
						return player.countGainableCards(event.player, "h", card => get.type(card) == "basic") > 1;
					},
					async cost(event, trigger, player) {
						event.result = await player
							.chooseCard(
								2,
								"h",
								function (card) {
									return get.type(card) == "basic";
								},
								"交给" + get.translation(trigger.player) + "两张基本牌"
							)
							.set("ai", function (card) {
								if (!get.event().check) {
									return 0;
								}
								return 7 - get.value(card);
							})
							.set(
								"check",
								(function () {
									if (get.attitude(player, trigger.player) > 0 && trigger.player.hasJudge("lebu")) {
										return 1;
									} else if (get.attitude(player, trigger.player) > 0 && trigger.player.hasJudge("bingliang")) {
										return 1;
									} else if (get.attitude(player, trigger.player) < 0 && trigger.player.hp == 1) {
										return 1;
									}
									return 0;
								})()
							)
							.forResult();
					},
					async content(event, trigger, player) {
						await player.give(event.cards, trigger.player);
						trigger.player.skip("phaseUse");
						const result = await trigger.player
							.chooseBool("是否视为对" + get.translation(player) + "使用一张【杀】")
							.set("source", player)
							.set("ai", function (event, player) {
								const source = get.event().source,
									sha = get.autoViewAs({ name: "sha" }, []);
								if (get.effect(source, sha, player, player) < 0 && get.attitude(source, player) < 0) {
									return 1;
								}
								if (get.effect(source, sha, player, player) > 0 && get.attitude(source, player) > 0) {
									return 0;
								}
								return 0;
							})
							.forResult();
						if (result.bool) {
							const sha = get.autoViewAs({ name: "sha" }, []);
							await trigger.player.useCard(sha, player);
						} else {
							const source = player;
							trigger.player.when({ player: "phaseAfter" }).then(async (event, trigger, player) => {
								player.addTempSkill("jlsg_xianger2", "phaseAfter");
								player.storage.jlsg_xianger2.add(source).sortBySeat();
								player.markSkill("jlsg_xianger2");
							});
						}
						if (
							trigger.player.getHistory("sourceDamage", evt => {
								return evt.getParent(trigger.name) == trigger;
							})
						) {
							trigger.player.skip("phaseDiscard");
							await player.draw(1);
						}
					},
				},
				jlsg_xianger2: {
					sub: true,
					sourceSkill: "jlsg_xianger",
					audio: false,
					init(player, skill) {
						player.setStorage(skill, [], true);
					},
					onremove: true,
					mark: true,
					marktext: "饵",
					intro: {
						content(storage, player) {
							if (!storage?.length) {
								return "";
							}
							const players = storage.filter(current => current?.isIn());
							return `出牌阶段开始时，${get.translation(players)}各对你造成一点伤害。`;
						},
					},
					trigger: {
						player: "phaseUseBegin",
					},
					forced: true,
					charlotte: true,
					async content(event, trigger, player) {
						const players = player
							.getStorage(event.name)
							.filter(current => current?.isIn())
							.sortBySeat(_status.currentPhase);
						for (const current of players) {
							await player.damage(1, current);
						}
						player.removeSkill(event.name);
					},
				},
				jlsg_juelie: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return game.hasPlayer(current => {
							return current.countCards("h") != player.countCards("h");
						});
					},
					filterTarget(card, player, target) {
						return target.countCards("h") != player.countCards("h");
					},
					async content(event, trigger, player) {
						const {
							targets: [target],
						} = event;
						const prompt = `选择将手牌数调整至${get.cnNumber(player.countCards("h"))}张，或令${get.translation(player)}视为对你使用一张杀`;
						const result = await target
							.chooseControl("调整手牌", "对你出杀")
							.set("prompt", prompt)
							.set("source", player)
							.set("ai", function () {
								const player = get.player(),
									source = get.event().source;
								if (player.countCards("h") > source.countCards("h") && player.hasShan()) {
									return "对你出杀";
								} else if (player.countCards("h") < source.countCards("h")) {
									return "调整手牌";
								} else if (get.effect(player, { name: "sha" }, source, player) > 0) {
									return "对你出杀";
								} else if (player.countCards("h") - source.countCards("h") >= 2) {
									return "对你出杀";
								}
								return "调整手牌";
							})
							.forResult();
						if (result.control == "调整手牌") {
							if (target.countCards("h") > player.countCards("h")) {
								await target.chooseToDiscard(target.countCards("h") - player.countCards("h"), true);
							} else {
								await target.drawTo(player.countCards("h"));
							}
						} else {
							await player.useCard(get.autoViewAs({ name: "sha" }, []), target, false);
						}
					},
					ai: {
						threaten: 2,
						order: 12,
						result: {
							target(player, target) {
								return player.countCards("h") - target.countCards("h");
							},
						},
					},
				},
				jlsg_xiwu: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					trigger: {
						player: "shaMiss",
					},
					shaRelated: true,
					check(event, player) {
						return get.effect(player, { name: "draw" }, player, player) + get.effect(event.target, { name: "guohe_copy2" }, player, player) > 0;
					},
					async content(event, trigger, player) {
						await player.draw(1);
						if (trigger.target.countDiscardableCards(player, "h")) {
							await player.discardPlayerCard(trigger.target, "h", true);
						}
					},
				},
			},
			translate: {
				jlsg_yinmeng: "姻盟",
				jlsg_yinmeng_info: "出牌阶段限X次，若你有手牌，你可以展示一名其他男性角色的一张手牌，然后展示你的一张手牌，若两张牌类型相同，你与其各摸一张牌；若不同，你弃置其展示的牌，X为你所损失的体力且至少为1",
				jlsg_xiwu: "习武",
				jlsg_xiwu_info: "当你使用的【杀】被目标角色的【闪】响应后，你可以摸一张牌，然后弃置其一张手牌。",
				jlsg_juelie: "决裂",
				jlsg_juelie_info: "出牌阶段限一次，你可以令一名手牌数与你不同的其他角色选择一项：将手牌数调整至与你相等；或视为你对其使用一张【杀】（不计入出牌阶段的使用限制）。",
				jlsg_xianger: "香饵",
				jlsg_xianger2: "香饵·标记",
				jlsg_xianger_info: "一名其他男性角色的回合开始时，你可以交给其两张基本牌。若如此做，该角色跳过出牌阶段，然后可以视为对你使用一张【杀】，否则下回合的出牌阶段受到你的1点伤害；若其在此阶段未造成伤害，则跳过弃牌阶段，且你摸一张牌。",
			},
		},
	},
	jlsgsr_guanyu: {
		1: {
			skill: {
				jlsg_wenjiu: {
					audio: "ext:极略/audio/skill/jlsg_wenjiu1.mp3",
					srlose: true,
					marktext: "酒",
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
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return player.countCards("h", { color: "black" }) > 0;
					},
					filterCard(card) {
						return get.color(card) == "black";
					},
					check(card) {
						return 6 - get.value(card);
					},
					discard: false,
					prepare(cards, player) {
						player.$give(1, player);
					},
					async content(event, trigger, player) {
						const next = player.addToExpansion(event.cards);
						next.gaintag.add(event.name);
						await next;
					},
					group: "jlsg_wenjiu_sha",
					subSkill: {
						sha: {
							audio: "ext:极略/audio/skill/jlsg_wenjiu2.mp3",
							trigger: {
								player: "shaBegin",
							},
							filter(event, player) {
								return player.countExpansions("jlsg_wenjiu");
							},
							check(event, player) {
								return get.attitude(player, event.target) < 0;
							},
							async content(event, trigger, player) {
								const result = await player
									.chooseCardButton("请弃置一张「酒」，该伤害+1点", true, player.getExpansions("jlsg_wenjiu"))
									.set("ai", function (button) {
										if (get.attitude(player, trigger.target) < 0) {
											return 1;
										}
										return 0;
									})
									.forResult();
								if (result.bool) {
									await player.loseToDiscardpile(result.links);
									trigger.baseDamage++;
									player
										.when({ player: ["shaMiss", "useCardAfter"] })
										.filter(evt => evt.card == trigger.card)
										.then(async (event, trigger, player) => {
											if (trigger.name != "useCard") {
												await player.draw(1);
											}
										});
								}
							},
						},
					},
					ai: {
						order: 10,
						result: {
							player(player) {
								return 2 - player.getExpansions("jlsg_wenjiu").length;
							},
						},
					},
				},
				jlsg_shuixi: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						player: "phaseZhunbeiBegin",
					},
					filter(event, player) {
						return player.countCards("h") > 0;
					},
					async cost(event, trigger, player) {
						event.result = await player
							.chooseCardTarget({
								filterCard: true,
								filterTarget(card, player, target) {
									return target != player;
								},
								ai1(card) {
									return get.value(card);
								},
								ai2(target) {
									return -get.attitude(player, target);
								},
								prompt: "水袭：展示一张手牌并选择一名其他角色",
							})
							.forResult();
					},
					async content(event, trigger, player) {
						const {
							targets: [target],
							cards: [card],
						} = event;
						player.showCards(card, "水袭");
						const suit = get.suit(card, player);
						const result = await target
							.chooseToDiscard(`请弃置一张${get.translation(suit + "2")}牌，否则失去1点体力`)
							.set("suit", suit)
							.set("filterCard", (card, player) => get.suit(card, player) == get.event().suit)
							.set("ai", card => {
								const player = get.player();
								if (player.hasSkillTag("maihp") && (player.hp > 2 || player.hasCard("tao", "h"))) {
									return -1;
								}
								return 7.9 - get.value(card);
							})
							.forResult();
						if (!result?.bool) {
							await target.loseHp();
							player.addTempSkill("jlsg_shuixi_ban", "phaseAfter");
						}
					},
					subSkill: {
						ban: {
							charlotte: true,
							mark: true,
							intro: {
								content: "水袭失败，不能使用【杀】",
							},
							mod: {
								cardEnabled(card, player) {
									if (get.name(card, player) == "sha") {
										return false;
									}
								},
							},
						},
					},
					ai: {
						expose: 0.4,
					},
				},
			},
			translate: {
				jlsg_wenjiu_info: "出牌阶段限一次，你可以将一张黑色手牌置于你的武将牌上，称为「酒」。当你使用【杀】选择目标后，你可以将一张「酒」置入弃牌堆，然后当此【杀】造成伤害时，该伤害+1；当此【杀】被【闪】响应后，你摸一张牌。",
				jlsg_shuixi_info: "准备阶段开始时，你可以展示一张手牌并选择一名其他角色，令其选择一项：弃置一张与之相同花色的手牌，或失去1点体力。若该角色因此法失去体力，则此回合的出牌阶段，你不能使用【杀】。",
			},
		},
	},
	jlsgsr_xiahoudun: {
		1: {
			skill: {
				jlsg_zhonghou: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					firstDo: true,
					trigger: {
						global: ["useCardBefore", "respondBefore"],
					},
					filter(event, player) {
						if (player.hasStorage("jlsg_zhonghou_use", event.player)) {
							return false;
						}
						return event.skill?.startsWith("jlsg_zhonghou");
					},
					direct: true,
					async content(event, trigger, player) {
						if (trigger.player == player) {
							if (player.isPhaseUsing()) {
								player.addTempSkill("jlsg_zhonghou_use");
								player.markAuto("jlsg_zhonghou_use", [player]);
							}
							await player.loseHp(1);
							return;
						} else {
							let prompt = `是否失去1点体力视为${get.translation(trigger.player)}使用一张${get.translation(trigger.card)}？`;
							const { bool } = await player.chooseBool(prompt, get.attitude(player, trigger.player) >= 6).forResult();
							if (!bool) {
								player.addTempSkill("jlsg_zhonghou_use");
								player.markAuto("jlsg_zhonghou_use", [trigger.player]);
								game.log(player, event.getRand() < 0.5 ? "丑拒了" : "蠢拒了", trigger.player);
								player.chat("拒绝");
								trigger.cancel();
								trigger.getParent().goto(0);
								await game.delayx();
							} else {
								await player.loseHp(1);
							}
						}
					},
					global: ["jlsg_zhonghou_global"],
					subSkill: {
						global: {
							sourceSkill: "jlsg_zhonghou",
							enable: ["chooseToUse", "chooseToRespond"],
							audio: "jlsg_zhonghou",
							hiddenCard(player, name) {
								return get.type(name) == "basic";
							},
							filter(event, player) {
								if (
									!game.hasPlayer(current => {
										if (!current.hasSkill("jlsg_zhonghou") || current.hasStorage("jlsg_zhonghou_use", player)) {
											return false;
										} else if (current.isDying()) {
											return false;
										}
										return current == player || player.inRangeOf(current);
									})
								) {
									return false;
								}
								for (let i of lib.inpile) {
									if (get.type(i) != "basic") {
										continue;
									}
									if (i == "sha" && lib.inpile_nature.some(nat => event.filterCard(get.autoViewAs({ name: i, nature: nat }), player, event))) {
										return true;
									}
									if (event.filterCard(get.autoViewAs({ name: i }), player, event)) {
										return true;
									}
								}
								return false;
							},
							chooseButton: {
								dialog() {
									var list = [];
									for (var i of lib.inpile) {
										var type = get.type(i);
										if (type != "basic") {
											continue;
										}
										list.push([type, "", i]);
										if (i == "sha") {
											for (var j of lib.inpile_nature) {
												list.push([type, "", i, j]);
											}
										}
									}
									return ui.create.dialog("忠候", [list, "vcard"]);
								},
								filter(button, player) {
									var evt = _status.event.getParent();
									return evt.filterCard(get.autoViewAs({ name: button.link[2], nature: button.link[3] }, []), player, evt);
								},
								check(button) {
									let player = _status.event.player;
									let card = get.autoViewAs({ name: button.link[2], nature: button.link[3] }, []);
									let val = _status.event.getParent().type == "phase" ? player.getUseValue(card) : 1;
									if (val <= 0) {
										return 0;
									}
									return val;
								},
								backup(links, player) {
									const backup = get.copy(get.info("jlsg_zhonghou_backup"));
									backup.viewAs = {
										name: links[0][2],
										nature: links[0][3],
									};
									return backup;
								},
							},
							ai: {
								fireAttack: true,
								respondSha: true,
								respondShan: true,
								skillTagFilter(player, tag) {
									return game.hasPlayer(current => {
										if (!current.hasSkill("jlsg_zhonghou") || current.hasStorage("jlsg_zhonghou_use", player)) {
											return false;
										} else if (current.isDying()) {
											return false;
										}
										return current == player || player.inRangeOf(current);
									});
								},
							},
						},
						backup: {
							selectCard: -1,
							filterCard: lib.filter.none,
							popupname: true,
							log: false,
							async precontent(event, trigger, player) {
								player.logSkill("jlsg_zhonghou");
							},
						},
						use: {
							onremove: true,
						},
					},
				},
				jlsg_ganglie: {
					audio: "ext:极略/audio/skill:1",
					trigger: {
						player: "phaseUseBegin",
					},
					srlose: true,
					check(event, player) {
						if (player.countCards("h") < 3 && player.hp < 2) {
							return false;
						}
						return player.countCards("hs", card => get.tag(card, "damage") && player.getUseValue(card));
					},
					async content(event, trigger, player) {
						await player.loseHp(1);
						player.addTempSkill("jlsg_ganglie_damage", "phaseAfter");
						player.addTempSkill("jlsg_ganglie_phaseEnd", "phaseAfter");
					},
					subSkill: {
						damage: {
							trigger: {
								source: "damageBegin",
							},
							filter(event) {
								return event.num > 0;
							},
							forced: true,
							async content(event, trigger, player) {
								trigger.num++;
								player.removeSkill(event.name);
							},
						},
						phaseEnd: {
							audio: "ext:极略/audio/skill:2",
							trigger: {
								player: "phaseEnd",
							},
							filter(event, player) {
								return player.getStat("damage") > 0;
							},
							forced: true,
							async content(event, trigger, player) {
								await player.draw(player.getStat("damage"));
							},
						},
					},
				},
			},
			translate: {
				jlsg_zhonghou: "忠侯",
				jlsg_zhonghou_info: "当你攻击范围内的一名角色需要使用或打出基本牌时，其可以声明之，然后你可以失去1点体力，视为其使用或打出之（每个出牌阶段限一次）。",
				jlsg_zhonghou_append: '<span style="font-family: yuanli">一名其他角色被你拒绝后，其本回合内不能再次发动忠候。你不能拒绝自己请求的忠候。</span>',
				jlsg_ganglie: "刚烈",
				jlsg_ganglie_info: "出牌阶段开始时，你可以失去1点体力，若如此做，当你于此回合内下一次造成伤害时，你令此伤害+1，回合结束时，你摸x张牌（x为你于此回合内造成的总伤害）。",
			},
		},
	},
	jlsgsr_zhugeliang: {
		1: {
			skill: {
				jlsg_sanfen: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return game.players.length >= 3;
					},
					filterTarget(card, player, target) {
						return target != player && target.countDiscardableCards(player, "he");
					},
					targetprompt: ["先出杀", "对你出杀"],
					selectTarget: 2,
					multitarget: true,
					async content(event, trigger, player) {
						const {
							targets: [target1, target2],
						} = event;
						const result1 = await target1
							.chooseToUse(`######请对${get.translation(target2)}使用一张【杀】，否则${get.translation(player)}弃置你一张牌`)
							.set("target2", target2)
							.set("filterCard", (card, player) => get.name(card, player) == "sha")
							.set("filterTarget", (card, player, target) => target == get.event().target2)
							.forResult();
						if (!result1?.bool) {
							await player.discardPlayerCard("he", target1);
						}
						const result2 = await target2
							.chooseToUse(`######请对${get.translation(player)}使用一张【杀】，否则其弃置你一张牌`)
							.set("source", player)
							.set("filterCard", (card, player) => get.name(card, player) == "sha")
							.set("filterTarget", (card, player, target) => target == get.event().source)
							.forResult();
						if (!result2?.bool) {
							await player.discardPlayerCard("he", target2);
						}
					},
					ai: {
						order: 8,
						result: {
							target: -3,
						},
						expose: 0.4,
						threaten: 3,
					},
				},
				jlsg_guanxing: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						player: ["phaseZhunbeiBegin", "phaseJieshuBegin"],
					},
					frequent: true,
					async content(event, trigger, player) {
						let num = Math.min(3, game.countPlayer());
						await player.chooseToGuanxing(num);
					},
					ai: {
						threaten: 1.2,
					},
				},
				jlsg_weiwo: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					mark: true,
					intro: {
						content(storage, player) {
							var str = "";
							if (player.countCards("h")) {
								str += "防止属性伤害";
							} else {
								str += "防止非属性伤害";
							}
							return str;
						},
					},
					trigger: {
						player: "damageBegin4",
					},
					filter(event, player) {
						if (event.hasNature() && player.countCards("h")) {
							return true;
						}
						if (!event.hasNature() && !player.countCards("h")) {
							return true;
						}
						return false;
					},
					forced: true,
					async content(event, trigger, player) {
						trigger.cancel();
					},
					ai: {
						nofire: true,
						nothunder: true,
						skillTagFilter(player, tag, arg) {
							if (tag == "nofire") {
								return player.countCards("h");
							} else if (tag == "nothunder") {
								return player.countCards("h");
							}
						},
						effect: {
							target(card, player, target, current) {
								if (get.tag(card, "natureDamage") && target.countCards("h") > 0) {
									return 0;
								} else if (card.name == "tiesuo" && target.countCards("h") > 0) {
									return [0, 0];
								} else if (!get.tag(card, "natureDamage") && !target.countCards("h")) {
									return [0, 0];
								}
							},
						},
					},
				},
			},
			translate: {
				jlsg_sanfen_info: "出牌阶段限一次，你可以选择两名其他角色，其中一名你选择的角色须对另一名角色使用一张【杀】，然后另一名角色须对你使用一张【杀】，你弃置不如此做者一张牌。（有距离限制）",
				jlsg_guanxing_info: "回合开始/结束阶段开始时，你可以观看牌堆顶的X张牌（X为存活角色的数量，且最多为3），将其中任意数量的牌以任意顺序置于牌堆顶，其余以任意顺序置于牌堆底。",
				jlsg_weiwo_info: "锁定技，当你有手牌时，你防止受到的属性伤害；当你没有手牌时，你防止受到的非属性伤害。",
			},
		},
	},
	jlsgsr_simayi: {
		1: {
			skill: {
				jlsg_guicai: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						global: "judge",
					},
					check(event, player) {
						const judge = event.judge(event.player.judging[0]);
						if (get.attitude(player, event.player) < 0) {
							return judge > 0;
						}
						if (get.attitude(player, event.player) > 0) {
							return judge < 0;
						}
						return 0;
					},
					async content(event, trigger, player) {
						let str = `${get.translation(trigger.player)}的${trigger.judgestr || ""}判定为
						${get.translation(trigger.player.judging[0])}，打出一张手牌代替之或亮出牌顶的一张牌代替之`;
						const result = await player
							.chooseCard(str, "h")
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
								const trigger = get.event().getParent().getTrigger();
								const player = get.player(),
									judging = _status.event.judging,
									result = trigger.judge(card) - trigger.judge(judging);
								const attitude = get.attitude(player, trigger.player);
								if (attitude == 0 || result == 0) {
									return 0;
								}
								if (attitude > 0) {
									return result - get.value(card) / 2;
								} else {
									return -result - get.value(card) / 2;
								}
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
					trigger: {
						player: "damageEnd",
						source: "damageSource",
					},
					filter(event, player) {
						const target = get.info("jlsg_langgu").logTarget(event, player);
						if (!target?.isIn()) {
							return false;
						}
						return target.countGainableCards(player, "he");
					},
					check(event, player) {
						const target = get.info("jlsg_langgu").logTarget(event, player);
						if (target == player && !player.getVEquips("baiyin").length) {
							return false;
						}
						return get.effect(target, { name: "shunshou_copy2" }, player, player) > 0;
					},
					logTarget(event, player) {
						if (event.source == event.player) {
							return player;
						} else if (event.source == player) {
							return event.player;
						}
						return event.source;
					},
					async content(event, trigger, player) {
						const [target] = event.targets;
						const result = await player
							.judge(function (card) {
								if (get.color(card, get.player()) == "black") {
									return 2;
								}
								return -2;
							})
							.set("judge2", result => result.bool)
							.forResult();
						if (result.bool && target.countGainableCards(player, "he")) {
							await player.gainPlayerCard(target, "he", true);
						}
					},
					ai: {
						expose: 0.2,
						maixie_defend: true,
						effect: {
							target(card, player, target) {
								if (player.countCards("he") > 1 && get.tag(card, "damage")) {
									if (player.hasSkillTag("jueqing", false, target)) {
										return [1, -1.5];
									}
									if (get.attitude(target, player) < 0) {
										return [1, 1];
									}
								}
							},
						},
					},
				},
				jlsg_zhuizun: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					enable: "chooseToUse",
					mark: true,
					intro: {
						content: "limited",
					},
					limited: true,
					skillAnimation: true,
					animationStr: "追尊",
					animationColor: "water",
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
						player.awakenSkill("jlsg_zhuizun");
						await player.recoverTo(1);
						const targets = game.filterPlayer(current => current != player).sortBySeat(_status.currentPhase);
						player.line(targets);
						for (const target of targets) {
							if (!target?.isIn()) {
								continue;
							}
							await target.chooseToGive("选择一张手牌交给" + get.translation(player), player, true, "h");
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
			},
			translate: {
				jlsg_guicai_info: "在任意角色的判定牌生效前，你可以选择一项：1、打出一张手牌代替之。2、亮出牌堆顶的一张牌代替之。",
				jlsg_langgu_info: "每当你造成或受到一次伤害后，你可以进行一次判定，若为黑色，你获得对方一张牌。",
				jlsg_zhuizun_info: "限定技，当你进入濒死状态时，你可以恢复体力至1点，令所有其他角色依次交给你一张手牌。然后当前回合结束后，你进行1个额外的回合。",
			},
		},
	},
	jlsgsr_sunquan: {
		1: {
			skill: {
				jlsg_quanheng: {
					srlose: true,
					audio: "ext:极略/audio/skill:1",
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return player.countCards("h") > 0;
					},
					chooseButton: {
						dialog() {
							let list = [
								["trick", "", "wuzhong"],
								["basic", "", "sha"],
							];
							return ui.create.dialog("权衡", [list, "vcard"]);
						},
						filter(button, player) {
							return lib.filter.filterCard({ name: button.link[2] }, player, get.event().getParent());
						},
						check(button) {
							const player = get.player();
							let shaTarget = false;
							const sha = get.autoViewAs({ name: "sha" }, "unsure");
							for (let i = 0; i < game.players.length; i++) {
								if (player.getUseValue(sha)) {
									shaTarget = true;
								}
							}
							if (shaTarget && !player.countCards("h", "sha")) {
								return button.link[2] == "sha" ? 1 : -1;
							}
							const hs = player.getCards("h");
							for (var i = 0; i < hs.length; i++) {
								if (5 - get.value(hs[i])) {
									return button.link[2] == "wuzhong" ? 1 : -1;
								}
							}
							return 0;
						},
						backup(links, player) {
							const backup = get.copy(get.info("jlsg_quanheng_backup"));
							backup.viewAs = { name: links[0][2] };
							return backup;
						},
						prompt(links, player) {
							return "至少一张手牌当" + get.translation(links[0][2]) + "使用";
						},
					},
					subSkill: {
						backup: {
							audio: "jlsg_quanheng",
							position: "hs",
							selectCard: [1, Infinity],
							filterCard: true,
							check(card) {
								if (ui.selected.cards.length > 0) {
									return -1;
								}
								return 5 - get.value(card);
							},
							popname: true,
							async precontent(event, _, player) {
								const id = get.id();
								event.result.card.storage ??= {};
								event.result.card.storage["jlsg_quanheng"] = id;
								player.logSkill("jlsg_quanheng");
								player
									.when({
										player: ["shaMiss", "useCardAfter"],
										global: "eventNeutralized",
									})
									.filter((evt, player, name) => {
										if (name == "eventNeutralized") {
											if (evt.type != "card" && evt.name != "_wuxie") {
												return false;
											}
										}
										return evt.card.storage?.["jlsg_quanheng"] == id;
									})
									.then(async (event, trigger, player) => {
										if (event.triggername != "useCardAfter") {
											let num = trigger.cards?.length;
											if (!num) {
												num = trigger.card.cards.length;
											}
											await player.draw(num);
										}
									});
							},
						},
					},
					ai: {
						order: 8,
						result: {
							player: 1,
						},
					},
				},
			},
			translate: {
				jlsg_quanheng_info: "出牌阶段限一次，你可以将至少一张手牌当【无中生有】或【杀】使用，若你以此法使用的牌被【无懈可击】或【闪】响应时，你摸等量的牌。",
			},
		},
	},
	jlsgsr_caocao: {
		1: {
			skill: {
				jlsg_zhaoxiang: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						global: "useCardToPlayered",
					},
					filter(event, player) {
						return event.card.name === "sha" && event.player !== player && !event.getParent().all_excluded && !event.excluded.includes(event.target);
					},
					async cost(event, trigger, player) {
						const check = get.effect(trigger.target, trigger.card, trigger.player, player) < 0;
						if (trigger.player.indexOf(player) || trigger.target.inRangeOf(player)) {
							event.result = await player
								.chooseToDiscard({
									prompt: get.prompt(event.skill, trigger.player),
									prompt2: `弃置一张牌令其选择一项：1.交给你一张牌；2.令此【杀】对${get.translation(trigger.target)}无效`,
									ai(card) {
										const { check } = get.event();
										if (!check) {
											return 0;
										}
										return get.unuseful2(card);
									},
									chooseonly: true,
									check,
								})
								.forResult();
						} else {
							event.result = await player
								.chooseBool({
									prompt: get.prompt(event.skill, trigger.player),
									prompt2: `令其选择一项：1.交给你一张牌；2.令此【杀】对${get.translation(trigger.target)}无效`,
									ai(event, player) {
										return get.event().check;
									},
									check,
								})
								.forResult();
						}
						if (event.result?.bool) {
							event.result.targets = [trigger.player];
						}
					},
					popup: false,
					async content(event, trigger, player) {
						if (event.cards?.length) {
							await player.discard({ cards: event.cards });
						}
						const [target] = event.targets;
						const result = await target
							.chooseToGive({
								target: player,
								prompt: `${get.translation(player)}对你发动了“招降”`,
								prompt2: `交给${get.translation(player)}一张牌，否则此【杀】对${get.translation(trigger.target)}无效`,
								position: "he",
								ai(card) {
									const { eff } = get.event();
									return get.value(card) - eff / 5;
								},
								eff: get.effect(trigger.target, trigger.card, target, target),
							})
							.forResult();
						if (!result?.bool || !result.cards?.length) {
							game.log(trigger.card, "对", trigger.trigger.target, "无效");
							trigger.getParent().excluded.add(trigger.target);
						}
					},
					ai: {
						expose: 0.5,
					},
				},
				jlsg_zhishi: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return player.countCards("h", "sha") || player.countCards("h", "shan");
					},
					filterCard(card) {
						return card.name == "sha" || card.name == "shan";
					},
					prompt: "选择一张【杀】或【闪】，并且选择一名有手牌的其他角色，发动【治世】。",
					filterTarget(card, player, target) {
						return target != player && target.countCards("h");
					},
					discard: false,
					lose: false,
					async content(event, trigger, player) {
						const {
							target,
							cards: [card],
						} = event;
						await player.showCards(card);
						const result = await target
							.chooseToDiscard({
								prompt: `${get.translation(player)}对你发动了“治世”`,
								prompt2: `弃置一张【${get.translation(card.name)}】，与${get.translation(player)}各回复1点体力，否则其对你造成1点伤害`,
								filterCard(card, player, event) {
									return get.event().name === get.name(card);
								},
								ai(card) {
									if (get.event().check) {
										return 0;
									}
									return 8 - get.value(card);
								},
								check: get.damageEffect(target, player, target) >= 0,
							})
							.forResult();
						if (result?.bool && result.cards?.length) {
							await player.recover();
							await target.recover();
						} else {
							await target.damage(player);
						}
					},
					ai: {
						basic: {
							order: 7,
						},
						result: {
							player(player) {
								return 1;
							},
							target(player, target) {
								return get.damageEffect(target, player, player);
							},
						},
					},
				},
			},
			translate: {
				jlsg_zhaoxiang_info: "当一名其他角色使用【杀】指定目标后，你可以令其选择一项：1、交给你一张牌。2、令此【杀】对该目标无效；若其或【杀】的目标在你的攻击范围内，你须先弃置一张手牌。",
				jlsg_zhishi_info: "出牌阶段限一次，你可以指定一名有手牌的其他角色，你选择其中一项执行：1.你展示一张【杀】令其弃置一张【杀】；2.你展示一张【闪】令其弃置一张【闪】。若其执行，你与其恢复1点体力，否则你对其造成1点伤害。",
			},
		},
		2: {
			skill: {
				jlsg_zhaoxiang: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						global: "useCardToPlayered",
					},
					filter(event, player) {
						return event.card.name === "sha" && event.player !== player && !event.getParent().all_excluded && !event.excluded.includes(event.target);
					},
					async cost(event, trigger, player) {
						const check = get.effect(trigger.target, trigger.card, trigger.player, player) < 0;
						if (trigger.player.indexOf(player) || trigger.target.inRangeOf(player)) {
							event.result = await player
								.chooseToDiscard({
									prompt: get.prompt(event.skill, trigger.player),
									prompt2: `弃置一张牌令其选择一项：1.交给你一张牌；2.令此【杀】对${get.translation(trigger.target)}无效`,
									ai(card) {
										const { check } = get.event();
										if (!check) {
											return 0;
										}
										return get.unuseful2(card);
									},
									chooseonly: true,
									check,
								})
								.forResult();
						} else {
							event.result = await player
								.chooseBool({
									prompt: get.prompt(event.skill, trigger.player),
									prompt2: `令其选择一项：1.交给你一张牌；2.令此【杀】对${get.translation(trigger.target)}无效`,
									ai(event, player) {
										return get.event().check;
									},
									check,
								})
								.forResult();
						}
						if (event.result?.bool) {
							event.result.targets = [trigger.player];
						}
					},
					popup: false,
					async content(event, trigger, player) {
						if (event.cards?.length) {
							await player.discard({ cards: event.cards });
						}
						const [target] = event.targets;
						const result = await target
							.chooseToGive({
								target: player,
								prompt: `${get.translation(player)}对你发动了“招降”`,
								prompt2: `交给${get.translation(player)}一张牌，否则此【杀】对${get.translation(trigger.target)}无效`,
								position: "he",
								ai(card) {
									const { eff } = get.event();
									return get.value(card) - eff / 5;
								},
								eff: get.effect(trigger.target, trigger.card, target, target),
							})
							.forResult();
						if (!result?.bool || !result.cards?.length) {
							game.log(trigger.card, "对", trigger.trigger.target, "无效");
							trigger.getParent().excluded.add(trigger.target);
						}
					},
					ai: {
						expose: 0.5,
					},
				},
				jlsg_zhishi: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filterTarget(card, player, target) {
						return player != target;
					},
					async content(event, trigger, player) {
						const target = event.target;
						const result = await target
							.chooseToDiscard({
								prompt: `${get.translation(player)}对你发动了“治世”`,
								prompt2: `弃置一张基本牌，否则${get.translation(player)}对你造成1点伤害，最后你回复1点体力`,
								position: "he",
								filterCard(card) {
									return get.type(card) === "basic";
								},
								ai(card) {
									const player = get.player(),
										source = get.event().getParent().player;
									if (player.hasSkillTag("maixie") && player.hp > 1) {
										return 0;
									} else if (get.recoverEffect(player, source, player) > 0) {
										return 7.5 - get.value(card);
									}
									return 0;
								},
							})
							.forResult();
						if (!result?.bool || !result.cards?.length) {
							await target.damage(player);
						}
						await target.recover(1);
					},
					ai: {
						order: 8,
						result: {
							target(player, target) {
								let result = 0;
								if (target.hasSkillTag("maixie_hp") || target.hasSkillTag("maixie")) {
									result += 0.5;
								}
								if (target.hp == 1 && (target.countCards("h") <= 1 || target.maxHp == 1)) {
									result -= 2;
								}
								if (target.hp < target.maxHp) {
									result += Math.min(0.4, target.countCards("h") * 0.1);
								}
								return result;
							},
						},
					},
				},
			},
			translate: {
				jlsg_zhaoxiang_info: "当一名其他角色使用【杀】指定目标后，你可以令其选择一项：1、交给你一张牌。2、令此【杀】对该目标无效；若其或【杀】的目标在你的攻击范围内，你须先弃置一张手牌。",
				jlsg_zhishi_info: "出牌阶段限一次，你可以令一名其他角色选择一项：1、弃置一张基本牌；2、受到你造成的一点伤害。然后其回复一点体力。",
			},
		},
		3: {
			skill: {
				jlsg_zhaoxiang: {
					audio: "ext:极略/audio/skill:1",
					trigger: {
						global: "useCardToPlayer",
					},
					filter(event, player) {
						if (event.card.name != "sha") {
							return false;
						} else if (event.player == player) {
							return false;
						}
						return event.player.countGainableCards(player, "h");
					},
					async cost(event, trigger, player) {
						event.result = await player
							.gainPlayerCard(get.prompt2("jlsg_zhaoxiang", trigger.player), trigger.player, "h")
							.set("ai", button => {
								if (get.event().check) {
									return get.event().getRand(button.link.cardid.toString());
								}
								return 0;
							})
							.set(
								"check",
								(function () {
									const gainEff = get.effect(trigger.player, { name: "shunshou_copy2" }, player, player),
										shaEff1 = get.effect(trigger.player, trigger.card, trigger.target, player),
										shaEff2 = get.effect(trigger.player, trigger.card, player, player);
									return gainEff + shaEff1 > 0 || gainEff + shaEff2 > 0;
								})()
							)
							.set("logSkill", ["jlsg_zhaoxiang", trigger.player])
							.set("chooseonly", true)
							.forResult();
						if (event.result?.bool) {
							event.result.skill_popup = false;
							event.result.targets = [trigger.player];
						}
					},
					async content(event, trigger, player) {
						const {
							cards,
							targets: [target],
						} = event;
						await player.gain(cards, target, "bySelf").set("ainimate", false);
						const result = await player
							.chooseControlList("招降", ["令此【杀】不能被响应", "将此【杀】的目标改为你"], true)
							.set("ai", () => get.event().choice)
							.set(
								"choice",
								(function () {
									const shaEff1 = get.effect(trigger.player, trigger.card, trigger.target, player),
										shaEff2 = get.effect(trigger.player, trigger.card, player, player);
									if (shaEff1 > shaEff2) {
										return 0;
									}
									return 1;
								})()
							)
							.forResult();
						if (result?.index == 0) {
							game.log(player, "令", trigger.card, "不能被响应");
							trigger.getParent().directHit.addArray(game.players);
						} else if (result?.index == 1) {
							game.log(player, "将", trigger.card, "的目标", trigger.target, "改为", player);
							trigger.targets.remove(trigger.target);
							trigger.targets.add(player);
							trigger.getParent().triggeredTargets1.remove(trigger.target);
							trigger.getParent().triggeredTargets1.add(player);
							trigger.getParent().targets.remove(trigger.target);
							trigger.getParent().targets.add(player);
						}
					},
					ai: {
						expose: 0.5,
					},
				},
				jlsg_zhishi: {
					audio: "ext:极略/audio/skill:2",
					trigger: {
						global: "damageEnd",
					},
					filter(event, player) {
						return event.num > 0 && event.player.isIn();
					},
					prompt(event, player) {
						return get.prompt("jlsg_zhishi", event.player);
					},
					prompt2: "令其从你拥有的随机两个能在此时机发动的技能中选择一个并发动",
					check(event, player) {
						return get.attitude(player, event.player) > 0;
					},
					logTarget: "player",
					async content(event, trigger, player) {
						const allList = lib.jlsg.characterList.slice(0);
						for (const current of game.filterPlayer2(() => true, undefined, true)) {
							allList.removeArray(get.nameList(current));
						}
						const skills = [];
						allList.randomSort();
						for (const name of allList) {
							if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1) {
								continue;
							}
							const skills2 = get.character(name).skills || [];
							for (const skill of skills2) {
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
										if (skills.length > 1) {
											break;
										}
									}
								}
							}
							if (skills.length > 1) {
								break;
							}
						}
						if (!skills.length) {
							return;
						}
						const buttons = skills.map(i => [i, '<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【' + get.translation(i) + "】</div><div>" + lib.translate[i + "_info"] + "</div></div>"]);
						const result = await trigger.player
							.chooseButton(true, ["选择要发动的技能", [buttons, "textbutton"]])
							.set("ai", button => get.skillRank(button.link, "out"))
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
			},
			translate: {
				jlsg_zhaoxiang_info: "当其他角色使用【杀】指定目标时，你可以获得其一张手牌，然后选择一项：1．令此【杀】不能被响应；2．将此【杀】的目标改为你。",
				jlsg_zhishi_info: "当任意角色受到伤害后，你可以令其从随机两个能在此时机发动的技能中选择一个并发动。",
			},
		},
	},
	jlsgsr_liubei: {
		1: {
			skill: {
				jlsg_rende: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						global: "phaseJieshuBegin",
					},
					filter(event, player) {
						return player.countGainableCards(event.player, "h") && event.player.isAlive();
					},
					async cost(event, trigger, player) {
						const num = player.countGainableCards(trigger.player, "h");
						event.result = await player
							.chooseCard(get.prompt("jlsg_rende", trigger, player), [1, num])
							.set("filterCard", (card, player, event) => lib.filter.canBeGained(card, get.event().source, player, event))
							.set("ai", card => {
								const player = get.player(),
									source = get.event().source;
								if (player == source) {
									return 6;
								}
								if (get.attitude(player, source) > 1) {
									if (source.countUsed("sha") > 0 && ["sha", "jiu"].includes(card.name)) {
										return 6.5 - get.value(card);
									}
									let skills = source.getSkills(false);
									for (let i = 0; i < skills.length; i++) {
										let info = get.info(skills[i]);
										if (info && info.enable == "phaseUse" && ui.selected.cards.length == 0) {
											return 6.6 - get.value(card);
										}
									}
									return 4 - get.value(card);
								}
								return get.value(card) < 0;
							})
							.set("source", trigger.player)
							.forResult();
						if (event.result?.bool) {
							event.result.targets = [trigger.player];
						}
					},
					async content(event, trigger, player) {
						await player.give(event.cards, trigger.player);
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
				},
				jlsg_chouxi: {
					audio: "ext:极略/audio/skill:2",
					usable: 1,
					srlose: true,
					enable: "phaseUse",
					filter(event, player) {
						return player.countDiscardableCards(player, "h");
					},
					filterCard: lib.filter.cardDiscardable,
					check(card) {
						return 6 - get.value(card);
					},
					filterTarget(card, player, target) {
						return player != target;
					},
					async content(event, trigger, player) {
						const cards = get.cards(2),
							target = event.targets[0];
						await game.cardsGotoOrdering(cards);
						await player.showCards(event.cards1);
						const types = cards.map(card => get.type2(card, false)).sort();
						let prompt = "弃置一张与展示牌类别均不同的牌，然后令" + get.translation(player) + "获得" + get.translation(event.cards1) + "，或受到来自" + get.translation(player) + "的1点伤害并获得其中一种类别的牌.";
						// value from card ownership
						let cardDiff = 0;
						for (let type of types) {
							let newCardDiff = cards.filter(c => get.type(c) == type).reduce((a, b) => a - get.value(b, player) * get.sgnAttitude(target, player) + get.value(b, target), 0);
							if (newCardDiff > cardDiff) {
								cardDiff = newCardDiff;
							}
						}
						const discard = await target
							.chooseToDiscard((card, player) => {
								return !get.event().types.includes(get.type2(card, player));
							})
							.set("dialog", [prompt, "hidden", cards])
							.set("ai", card => {
								if (card.name == "tao") {
									return -1;
								}
								return get.event().diff - get.value(card);
							})
							.set("types", types)
							.set("diff", 2.5 * get.damageEffect(target, player) - cardDiff)
							.forResult();
						if (discard.bool) {
							await player.gain(cards, "gain2");
						} else {
							await target.damage(1, player);
							if (!target.isIn()) {
								return;
							}
							if (types.length == 1) {
								await target.gain(cards, "gain2");
							} else {
								let values = {},
									choice = 0;
								for (let card of cards) {
									let type = get.type2(card);
									values[type] = values[type] || 0;
									values[type] += get.value(card, player) + (get.attitude(player, target) < -1 ? get.value(card, target) : 0);
								}
								if (Object.keys(values).length) {
									choice = Object.keys(values).find(type => values[type] == Math.max(...Object.values(types)));
								}
								const { control } = await target
									.chooseControl(types)
									.set("dialog", ["仇袭：选择一种类型的卡牌卡牌获得之", cards])
									.set("ai", () => {
										return get.event().choice;
									})
									.set("choice", choice)
									.forResult();
								const list = [
									[target, []],
									[player, []],
								];
								target.popup(control);
								for (let card of cards) {
									if (get.type2(card, target) == control) {
										list[0][1].push(card);
									} else {
										list[1][1].push(card);
									}
								}
								await game
									.loseAsync({
										gain_list: list,
										cards,
									})
									.setContent("gaincardMultiple");
							}
						}
					},
					ai: {
						order: 4,
						result: {
							player: 0.5,
							target: -1,
						},
					},
				},
			},
			translate: {
				jlsg_rende_info: "任一角色的结束阶段结束时，你可以将任意数量的手牌交给该角色，然后该角色进行1个额外的出牌阶段。",
				jlsg_chouxi_info: "出牌阶段限一次，你可以弃置一张手牌并展示牌堆顶的两张牌，然后令一名其他角色选择一项：1. 弃置一张与展示牌类别均不同的牌，然后令你获得展示的牌；2. 受到你造成的1点伤害并获得其中一种类别的牌，然后你获得其余的牌。",
			},
		},
	},
	jlsgsr_luxun: {
		1: {
			skill: {
				jlsg_dailao: {
					audio: "ext:极略/audio/skill:2",
					usable: 1,
					srlose: true,
					enable: "phaseUse",
					filterTarget(cards, target, player) {
						return player != target;
					},
					complexCard: true,
					selectCard: [0, 1],
					filterCard: lib.filter.cardDiscardable,
					position: "he",
					check(card) {
						return 6 - get.value(card);
					},
					async content(event, trigger, player) {
						const {
							cards: [card],
							targets: [target],
						} = event;
						if (!card) {
							await game.asyncDraw([player, target]);
						} else {
							await target.chooseToDiscard("he", true);
						}
						await player.turnOver();
						await target.turnOver();
					},
					ai: {
						order: 9,
						result: {
							player(player) {
								if (ui.selected.cards.length > 0) {
									if (player.isTurnedOver()) {
										return 3;
									}
									if (!player.isTurnedOver()) {
										return -4;
									}
								}
								if (ui.selected.cards.length == 0) {
									if (player.isTurnedOver()) {
										return 4;
									}
									if (!player.isTurnedOver()) {
										return -3;
									}
								}
							},
							target(target, player) {
								if (ui.selected.cards.length > 0) {
									if (target.isTurnedOver()) {
										return 3;
									}
									if (!target.isTurnedOver()) {
										return -4;
									}
								}
								if (ui.selected.cards.length == 0) {
									if (target.isTurnedOver()) {
										return 4;
									}
									if (!target.isTurnedOver()) {
										return -3;
									}
								}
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
							trigger: {
								player: "useCard",
							},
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
								event.result = await player
									.chooseToDiscard(get.prompt("jlsg_youdi", trigger.respondTo[0]), [1, Infinity])
									.set("chooseonly", true)
									.set("ai", card => (get.event().check ? 4 - get.value(card) : 0))
									.set(
										"check",
										(function () {
											return get.attitude(player, trigger.respondTo[0]) <= 0;
										})()
									)
									.forResult();
								if (event.result?.bool) {
									event.result.targets = [trigger.respondTo[0]];
								}
							},
							async content(event, trigger, player) {
								await player.discard(event.cards);
								await trigger.respondTo[0].chooseToDiscard(event.cards.length, "he", true);
							},
						},
					},
				},
			},
			translate: {
				jlsg_dailao_info: "出牌阶段限一次，你可以令一名其他角色与你各摸一张牌或各弃置一张牌，然后你与其依次将武将牌翻面。",
				jlsg_youdi_info: "若你的武将牌背面朝上，你可以翻面并视为你使用一张【闪】。你使用【闪】响应一名角色使用的【杀】时，你可以弃置任意数量的手牌，然后该角色弃置等量的牌。",
			},
		},
	},
	jlsgsr_lvbu: {
		1: {
			skill: {
				jlsg_jiwu: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filterCard() {
						return true;
					},
					selectCard() {
						return get.select(Math.max(0, Math.min(1, _status.event.player.countCards("h") - 1)));
					},
					check(card) {
						const player = get.player();
						if (player.countCards("h") > player.maxHp) {
							return 0;
						}
						if (get.name(card) != "sha") {
							return 0;
						}
						return player.getUseValue(card, false);
					},
					discard: false,
					lose: false,
					prompt: "选择保留的手牌",
					async content(event, _, player) {
						if (event.cards?.length) {
							await player.discard(player.getCards("h").removeArray(event.cards));
						} else if (!player.countCards("h")) {
							await player.draw(1);
						}
						player.addTempSkill("jlsg_jiwu_damage");
						player.addTempSkill("jlsg_jiwu_buff");
					},
					mod: {
						selectTarget(card, player, range) {
							if (card.name != "sha") {
								return;
							}
							if (range[1] == -1) {
								return;
							}
							if (player.countCards("e")) {
								if (!card.cards || player.countCards("e", eCard => !card.cards.includes(eCard))) {
									return;
								}
							}
							range[1] += 2;
						},
					},
					subSkill: {
						damage: {
							audio: "ext:极略/audio/skill:true",
							trigger: {
								source: "damageBegin1",
							},
							filter(event) {
								return event.card?.name == "sha";
							},
							forced: true,
							charlotte: true,
							async content(event, trigger, player) {
								trigger.num++;
								player.removeSkill(event.name);
							},
						},
						buff: {
							charlotte: true,
							mod: {
								attackRangeBase(player, num) {
									return Infinity;
								},
							},
						},
					},
					ai: {
						order() {
							return lib.card.sha.ai.order + 0.1;
						},
						result: {
							player(player, target) {
								if (player.countCards("h") == 0) {
									return 1;
								}
								if (player.hasSkill("jiu") || player.hasSkill("tianxianjiu")) {
									return 3;
								}
								return 4 - player.countCards("h");
							},
						},
						effect: {
							target(card, player, target) {
								if (get.subtype(card) == "equip1") {
									let num = 0;
									for (let i = 0; i < game.players.length; i++) {
										if (get.attitude(player, game.players[i]) < 0) {
											num++;
											if (num > 1) {
												return [0, 0, 0, 0];
											}
										}
									}
								}
							},
						},
					},
				},
				jlsg_sheji: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					trigger: {
						global: "damageSource",
					},
					filter(event, player) {
						return player.countDiscardableCards(player, "he") && event.source && event.source.getEquips(1).length && event.source != player;
					},
					async cost(event, trigger, player) {
						let prompt = "弃置一张牌，然后",
							cards = trigger.source.getEquips(1).filter(card => {
								return lib.filter.canBeGained(card, player, trigger.source);
							});
						if (cards.length) {
							prompt += "获得" + get.translation(trigger.source) + "装备区中的" + get.translation(cards);
						} else {
							prompt += "无事发生";
						}
						event.result = await player
							.chooseToDiscard("he", get.prompt("jlsg_sheji", trigger.source), prompt)
							.set("ai", function (card) {
								let eff = get.event().eff;
								if (typeof eff === "number") {
									return eff - get.value(card);
								}
								return 0;
							})
							.set(
								"eff",
								(function () {
									let es = trigger.source.getEquips(1).filter(card => {
										return lib.filter.canBeGained(card, player, trigger.source);
									});
									if (!es.length) {
										return false;
									}
									if (get.attitude(player, trigger.source) > 0) {
										return (
											-2 *
											es.reduce((acc, card) => {
												return acc + get.value(card, trigger.source);
											}, 0)
										);
									}
									return es.reduce((acc, card) => {
										return acc + get.value(card, player);
									}, 0);
								})()
							)
							.forResult();
					},
					logTarget: "source",
					async content(event, trigger, player) {
						const cards = trigger.source.getEquips(1).filter(card => {
							return lib.filter.canBeGained(card, player, trigger.source);
						});
						if (cards.length) {
							await player.gain(cards, trigger.source, "give", "bySelf");
						}
					},
					group: ["jlsg_sheji_sha", "jlsg_sheji_wushuang"],
					subSkill: {
						sha: {
							sub: true,
							sourceSkill: "jlsg_sheji",
							audio: "jlsg_sheji",
							enable: ["chooseToUse", "chooseToRespond"],
							filterCard(card, player, event) {
								return get.type(card) == "equip";
							},
							viewAs: { name: "sha" },
							viewAsFilter(player) {
								return player.countCards("he", card => get.type(card) == "equip") != 0;
							},
							position: "he",
							prompt: "将一张装备牌当【杀】使用或打出",
							check(card) {
								if (get.subtype(card) == "equip1") {
									return 10 - get.value(card);
								}
								return 7 - get.equipValue(card);
							},
							mod: {
								targetInRange(card) {
									if (_status.event.skill == "jlsg_sheji_sha") {
										return true;
									}
								},
							},
							ai: {
								order() {
									return lib.card.sha.ai.order + 0.1;
								},
								respondSha: true,
								skillTagFilter(player) {
									if (!player.countCards("he")) {
										return false;
									}
								},
							},
						},
						wushuang: {
							sub: true,
							sourceSkill: "jlsg_sheji",
							audio: false,
							trigger: {
								player: "useCardToPlayered",
							},
							forced: true,
							filter(event, player) {
								let skill = get.sourceSkillFor(event);
								return event.card.name == "sha" && !event.getParent().directHit.includes(event.target) && skill == "jlsg_sheji";
							},
							logTarget: "target",
							async content(event, trigger, player) {
								let id = trigger.target.playerid;
								let map = trigger.getParent().customArgs;
								if (!map[id]) {
									map[id] = {};
								}
								if (typeof map[id].shanRequired == "number") {
									map[id].shanRequired++;
								} else {
									map[id].shanRequired = 2;
								}
							},
						},
					},
				},
			},
			translate: {
				jlsg_jiwu_info: "出牌阶段限一次，你可以将你的手牌调整至一张，若如此做，本回合你的攻击范围无限，且你下一次使用的【杀】造成的伤害+1。锁定技，若你的装备区没有牌，你使用【杀】可以额外指定至多两名目标。",
				jlsg_sheji_info: "当一名装备区有武器牌的其他角色对另一名角色造成伤害后，你可以弃置一张牌，然后获得该角色的武器牌。你可以将装备牌当无距离限制的【杀】使用或打出，你以此法使用的【杀】须连续使用两张【闪】才能抵消。",
			},
		},
	},
	jlsgsr_guojia: {
		1: {
			skill: {
				jlsg_yiji: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					inherit: "yiji",
					getIndex: () => 1,
					async content(event, trigger, player) {
						const { cards } = await game.cardsGotoOrdering(get.cards(2));
						if (_status.connectMode) {
							game.broadcastAll(function () {
								_status.noclearcountdown = true;
							});
						}
						event.given_map = {};
						let stop = false;
						while (cards.length > 0) {
							const { bool, links } =
								cards.length == 1
									? { links: cards.slice(0), bool: true }
									: await player
											.chooseCardButton("遗计：请选择要分配的牌", true, cards, [1, cards.length])
											.set("ai", () => {
												if (ui.selected.buttons.length == 0) {
													return 1;
												}
												return 0;
											})
											.forResult();
							if (!bool) {
								stop = true;
								break;
							}
							cards.removeArray(links);
							event.togive = links.slice(0);
							const { targets } = await player
								.chooseTarget("选择一名角色获得" + get.translation(links), true)
								.set("ai", target => {
									const att = get.attitude(_status.event.player, target);
									if (_status.event.enemy) {
										return -att;
									} else if (att > 0) {
										return att / (1 + target.countCards("h"));
									} else {
										return att / 100;
									}
								})
								.set("enemy", get.value(event.togive[0], player, "raw") < 0)
								.forResult();
							if (targets?.length) {
								const id = targets[0].playerid,
									map = event.given_map;
								if (!map[id]) {
									map[id] = [];
								}
								map[id].addArray(event.togive);
							}
						}
						if (stop) {
							if (_status.connectMode) {
								game.broadcastAll(function () {
									delete _status.noclearcountdown;
									game.stopCountChoose();
								});
							}
							return;
						}
						const list = [];
						for (const i in event.given_map) {
							const source = (_status.connectMode ? lib.playerOL : game.playerMap)[i];
							player.line(source, "green");
							if (player !== source && (get.mode() !== "identity" || player.identity !== "nei")) {
								player.addExpose(0.2);
							}
							list.push([source, event.given_map[i]]);
						}
						await game
							.loseAsync({
								gain_list: list,
								giver: player,
								animate: "draw",
							})
							.setContent("gaincardMultiple");
						await game.delay();
						if (list.length == 1) {
							const result = await player
								.judge("jlsg_yiji", result => {
									if (result.suit == "heart") {
										return 2;
									}
									return -2;
								})
								.set("judge2", result => result.bool)
								.forResult();
							if (result.bool) {
								await player.recover(1);
							}
						}
					},
				},
			},
			translate: {
				jlsg_yiji_info: "当你受到伤害后，可以观看牌堆顶的两张牌，并将其交给任意名角色，若你将所有的牌交给了同一名角色，你进行一次判定：判定牌为红桃，恢复1点体力。",
			},
		},
	},
	jlsgsr_huanggai: {
		1: {
			skill: {
				jlsg_zhaxiang: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						let sha = get.autoViewAs({ name: "sha" }, []);
						return game.hasPlayer(current => {
							return current.canUse(sha, player, false, false);
						});
					},
					filterTarget(card, player, target) {
						let sha = get.autoViewAs({ name: "sha" }, []);
						return player != target && target.canUse(sha, player, false, false);
					},
					async content(event, trigger, player) {
						const {
								targets: [target],
							} = event,
							sha = get.autoViewAs({ name: "sha" }, []);
						await target.useCard(sha, player, false, "noai");
						if (!player.isIn()) {
							return;
						}
						await player.draw(2);
						sha.storage = { jlsg_zhaxiang: true };
						if (player.canUse(sha, target, false, false)) {
							await player.useCard(sha, target, false);
						}
					},
					ai: {
						order: 4,
						unequip: true,
						unequip_ai: true,
						skillTagFilter(player, tag, arg) {
							if (tag == "unequip" && arg?.card?.name == "sha" && arg?.card?.storage?.jlsg_zhaxiang) {
								return true;
							}
							return false;
						},
						result: {
							player(player) {
								const sha = get.autoViewAs({ name: "sha" }, []);
								return player.getUseValue(sha, false, false);
							},
							target(player, target) {
								if (!player.hasShan() && player.hp <= 1) {
									return 0;
								}
								return -1;
							},
						},
					},
				},
			},
			translate: {
				jlsg_zhaxiang_info: "出牌阶段限一次，你可以指定一名其它角色，视为该角色对你使用一张【杀】，然后你摸两张牌并视为对其使用一张【杀】（你的此【杀】无视防具）。",
			},
		},
	},
	jlsgsr_ganning: {
		1: {
			skill: {
				jlsg_jiexi: {
					audio: "ext:极略/audio/skill:1",
					srlose: true,
					usable: 1,
					enable: "phaseUse",
					filter(event, player) {
						return game.hasPlayer(current => player.canCompare(current));
					},
					filterTarget(card, target, player) {
						return player.canCompare(target);
					},
					prompt: "你可以与一名其他角色拼点，若你赢，视为对其使用一张【过河拆桥】。你可重复此流程直到你以此法拼点没赢",
					async content(event, trigger, player) {
						const {
								targets: [target],
							} = event,
							guohe = get.autoViewAs({ name: "guohe" }, []);
						while (player.canCompare(target)) {
							const compare = await player.chooseToCompare(target).forResult();
							if (compare?.bool) {
								if (player.canUse(guohe, target)) {
									await player.useCard(guohe, target);
								}
								const result = await player
									.chooseBool(`是否再次${get.translation(target)}对发动〖劫袭〗?`)
									.set("ai", (event, player) => {
										const {
											targets: [target],
										} = event;
										let att = Math.sign(get.attitude(player, target));
										return att * get.info("jlsg_jiexi").ai.result.target(player, target) > 0;
									})
									.forResult();
								if (!result?.bool) {
									break;
								}
							} else {
								break;
							}
						}
					},
					ai: {
						order: 9,
						result: {
							target(player, target) {
								const att = get.attitude(player, target);
								const nh = target.countCards("h");
								if (att > 0) {
									const js = target.getCards("j");
									if (js.length) {
										const jj = js[0].viewAs ? { name: js[0].viewAs } : js[0];
										if (jj.name == "guohe" || js.length > 1 || get.effect(target, jj, target, player) < 0) {
											return 3;
										}
									}
									if (target.getEquip("baiyin") && target.isDamaged() && get.recoverEffect(target, player, player) > 0) {
										if (target.hp == 1 && !target.hujia) {
											return 1.6;
										}
										if (target.hp == 2) {
											return 0.01;
										}
										return 0;
									}
								}
								const es = target.getCards("e");
								const noe = es.length == 0 || target.hasSkillTag("noe");
								const noe2 = es.length == 1 && es[0].name == "baiyin" && target.isDamaged();
								const noh = nh == 0 || target.hasSkillTag("noh");
								if (noh && (noe || noe2)) {
									return 0;
								}
								if (att <= 0 && !target.countCards("he")) {
									return 1.5;
								}
								return -1.5;
							},
						},
					},
				},
				jlsg_youxia: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					enable: "phaseUse",
					filter(event, player) {
						return !player.isTurnedOver();
					},
					filterTarget(card, target, player) {
						return player != target && target.countGainableCards(player, "he") > 0;
					},
					selectTarget: [1, 2],
					multitarget: true,
					multiline: true,
					async content(event, trigger, player) {
						await player.turnOver();
						for (let target of event.targets.sortBySeat()) {
							await player.gainPlayerCard(target, "he");
						}
					},
					mod: {
						targetEnabled(card, player, target, now) {
							if (target.isTurnedOver()) {
								if (card.name == "sha" || card.name == "juedou") {
									return false;
								}
							}
						},
					},
					ai: {
						order: 9,
						result: {
							player: -2,
							target(player, target) {
								if (get.attitude(player, target) <= 0) {
									return target.countCards("he") > 0 ? -1.5 : 1.5;
								}
								return 0;
							},
						},
					},
				},
			},
			translate: {
				jlsg_jiexi: "劫袭",
				jlsg_jiexi_info: "出牌阶段，你可以与一名其他角色拼点，若你赢，视为对其使用一张【过河拆桥】。你可重复此流程直到你以此法拼点没赢。",
				jlsg_youxia: "游侠",
				jlsg_youxia_info: "出牌阶段，若你的武将牌正面朝上，你可以将你的武将牌翻面，然后从一至两名其他角色处各获得一张牌；锁定技，若你的武将牌背面朝上，你不能成为【杀】和【决斗】的目标。",
			},
		},
		2: {
			skill: {
				jlsg_jiexi: {
					audio: "ext:极略/audio/skill:true",
					srlose: true,
					mod: {
						targetEnabled(card, player, target) {
							if (target.isTurnedOver()) {
								if (card.name == "nanman" || card.name == "shandian") {
									return false;
								}
							}
						},
					},
					enable: "phaseUse",
					filter(event, player) {
						if (!game.hasPlayer(current => player.canCompare(current))) {
							return false;
						}
						return !player.isTurnedOver() && !player.hasSkill("jlsg_jilve_ban");
					},
					filterTarget(card, player, target) {
						return player.canCompare(target);
					},
					async content(event, trigger, player) {
						const target = event.targets[0];
						const result = await player.chooseToCompare(target).forResult();
						if (result.bool) {
							const guohe = get.autoViewAs({ name: "guohe" }, []);
							if (player.canUse(guohe, target)) {
								await player.useCard(guohe, target);
							}
						} else {
							game.log(player, "#y", "【劫袭】", "本回合失效了");
							player.addTempSkill("jlsg_jilve_ban");
						}
						if (!player.isTurnedOver() && player.countCards("h") < 4) {
							await player.turnOver(true);
							await player.draw();
						}
					},
					subSkill: {
						ban: {
							charlotte: true,
						},
					},
					ai: {
						order: 5,
						result: {
							target(player, target) {
								let att = get.attitude(player, target);
								let nh = target.countCards("h");
								if (att > 0) {
									let js = target.getCards("j");
									if (js.length) {
										let jj = js[0].viewAs ? { name: js[0].viewAs } : js[0];
										if (jj.name == "guohe" || js.length > 1 || get.effect(target, jj, target, player) < 0) {
											return 3;
										}
									}
									if (target.getVEquip("baiyin") && target.isDamaged() && get.recoverEffect(target, player, player) > 0) {
										if (target.hp == 1 && !target.hujia) {
											return 1.6;
										}
										if (target.hp == 2) {
											return 0.01;
										}
										return 0;
									}
								}
								let es = target.getCards("e");
								let noe = es.length == 0 || target.hasSkillTag("noe");
								let noe2 = es.length == 1 && es[0].name == "baiyin" && target.isDamaged();
								let noh = nh == 0 || target.hasSkillTag("noh");
								if (noh && (noe || noe2)) {
									return 0;
								}
								if (att <= 0 && !target.countCards("he")) {
									return 1.5;
								}
								return -1.5;
							},
						},
					},
				},
				jlsg_youxia: {
					audio: "ext:极略/audio/skill:2",
					srlose: true,
					mod: {
						targetEnabled(card, player, target) {
							if (target.isTurnedOver()) {
								if (card.name == "sha" || card.name == "bingliang") {
									return false;
								}
							}
						},
					},
					enable: "phaseUse",
					usable: 1,
					filter(event, player) {
						return game.hasPlayer(current => {
							if (current == player) {
								return false;
							}
							return current.countDiscardableCards(player, "hej");
						});
					},
					selectTarget: [1, 2],
					filterTarget(card, target, player) {
						return player != target && target.countDiscardableCards(player, "hej");
					},
					multitarget: true,
					multiline: true,
					async content(event, trigger, player) {
						await player.turnOver();
						event.targets.sortBySeat();
						for (let target of event.targets) {
							await player.discardPlayerCard("hej", target, true);
						}
					},
					ai: {
						order: 5,
						result: {
							player: -1,
							target(player, target) {
								return get.effect(target, { name: "guohe_copy" }, player, target);
							},
						},
					},
				},
			},
			translate: {
				jlsg_jiexi_info: "若你的武将牌正面朝上，你可以指定一名有手牌的角色进行拼点：若你赢，你视为对其使用一张【过河拆桥】，否则本回合不可发动此技能；锁定技，若你的武将牌正面朝上并触发技能〈劫袭〉后，且你的手牌数小于4时，你将武将牌背面朝上并摸一张牌；若你的武将牌背面朝上，你不能成为【南蛮入侵】和【闪电】的目标。",
				jlsg_youxia_info: "出牌阶段限一次，你可以将你的武将牌翻面，然后从1至2名其他角色的区域各弃置一张牌；锁定技，若你的武将牌背面朝上，你不能成为【杀】和【兵粮寸断】的目标。",
			},
		},
	},
};
