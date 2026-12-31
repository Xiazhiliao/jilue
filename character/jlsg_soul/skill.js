import { lib, game, ui, get, ai, _status } from "../../../../noname.js";

/** @type { importCharacterConfig['skill'] } */
const skills = {
	jlsg_guixin: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "damageEnd",
		},
		filter(event) {
			return event.num > 0;
		},
		getIndex(event, player) {
			return event.num;
		},
		check(event, player) {
			if (
				player.isTurnedOver() ||
				event.num > 1 ||
				(game.countPlayer() - 1 < 5 &&
					game.countPlayer(function (current) {
						return get.attitude(player, current) <= 0 && current.countGainableCards(player, "hej") > 0;
					}) >=
						game.countPlayer(function (currentx) {
							return get.attitude(player, currentx) > 0 && currentx.countGainableCards(player, "hej") > 0;
						}))
			) {
				return true;
			}
			let num = game.countPlayer(function (current) {
				if (current.countCards("he") && current != player && get.attitude(player, current) <= 0) {
					return true;
				}
				if (current.countCards("j") && current != player && get.attitude(player, current) > 0) {
					return true;
				}
			});
			return num >= 2;
		},
		logTarget(event, player) {
			return game.filterPlayer(current => current != player).sortBySeat(player);
		},
		async content(event, trigger, player) {
			const targets = event.targets;
			let num = 0,
				tryTime = 5;
			while (num < 4 && tryTime-- > 0) {
				for (let i = 0; i < targets.length; i++) {
					const target = targets[i];
					let gainableCards = target.getGainableCards(player, "hej");
					if (gainableCards.length) {
						await player.gain(gainableCards.randomGet(), target, "giveAuto", "bySelf");
					}
				}
				let history = player.getHistory("gain", evt => evt.getParent() == event);
				num = history.reduce((t, evt) => t + evt.cards.length, 0);
				if (targets.every(i => !i.countGainableCards(player, "hej"))) {
					break;
				}
			}
			await player.turnOver();
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten(player, target) {
				if (target.hp == 1) {
					return 2.5;
				}
				return 1;
			},
			effect: {
				target(card, player, target) {
					if (get.tag(card, "damage")) {
						if (player.hasSkillTag("jueqing", false, target)) {
							return [1, -2];
						}
						if (target.hp == 1) {
							return 0.8;
						}
						if (target.isTurnedOver()) {
							return [0, 3];
						}
						const num = game.countPlayer(function (current) {
							if (current.countCards("he") && current != player && get.attitude(player, current) <= 0) {
								return true;
							}
							if (current.countCards("j") && current != player && get.attitude(player, current) > 0) {
								return true;
							}
						});
						if (num > 2) {
							return [0, 1];
						}
						if (num == 2) {
							return [0.5, 1];
						}
					}
				},
			},
		},
	},
	jlsg_feiying: {
		mod: {
			cardUsable(card, player) {
				if (player.isDamaged()) {
					return;
				}
				const color = ["unsure", "black"].includes(get.color(card, player));
				if (color && card.name == "sha") {
					return Infinity;
				}
			},
			targetInRange(card, player) {
				if (player.isDamaged()) {
					return;
				}
				const color = ["unsure", "black"].includes(get.color(card, player));
				if (color && card.name == "sha") {
					return true;
				}
			},
			cardname(card, player) {
				if (player.isHealthy() || get.position(card) !== "h") {
					return;
				}
				const color = get.color(card, player);
				if (["unsure", "red"].includes(color) && get.type(card, null, false) == "equip") {
					return "tao";
				}
			},
			aiOrder(player, card, num) {
				if (
					player.isDamaged() ||
					!player.hasCard(card => {
						const color1 = get.color(card, player);
						return color1 == "red" && card.name == "sha";
					}, "hs")
				) {
					return;
				}
				const color2 = get.color(card, player);
				if (color2 == "black" && card.name == "sha") {
					return num - 2;
				}
			},
		},
		locked: true,
	},
	jlsg_huju: {
		audio: "ext:极略/audio/skill:3",
		logAudio(event, player) {
			if (event?.player === player) {
				return "ext:极略/audio/skill/jlsg_huju3.mp3";
			}
			return [1, 2].map(index => `ext:极略/audio/skill/jlsg_huju${index}.mp3`);
		},
		trigger: {
			global: "phaseBegin",
		},
		derivation: ["zhiheng", "jlsg_hufu", "jlsg_xionglve"],
		forced: true,
		async content(event, trigger, player) {
			await player.draw(4);
			if (trigger.player == player) {
				await player.loseMaxHp(1);
				await player.changeSkills(lib.skill[event.name].derivation, ["jlsg_huju"]).set("$handle", lib.jlsg.changeSkillsHandle);
			}
		},
	},
	jlsg_hufu: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filter: (event, player) => game.hasPlayer(current => current != player && current.countCards("e")),
		filterTarget: (card, player, target) => target != player && target.countCards("e"),
		async content(event, trigger, player) {
			const num = event.target.countCards("e");
			await event.target.chooseToDiscard(`${get.translation(player)}对你发动“虎缚”，请弃置${num}张牌`, true, [num, num], "he");
		},
		ai: {
			expose: 0.2,
			order: 9,
			result: {
				target(player, target) {
					return -target.countCards("e");
				},
			},
		},
	},
	jlsg_yanmie: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return player.countDiscardableCards(player, "he", { suit: "spade" });
		},
		check(card) {
			return 7 - get.value(card);
		},
		position: "he",
		filterCard(card, player) {
			if (get.suit(card) != "spade") {
				return false;
			}
			return lib.filter.cardDiscardable(card, player, "jlsg_yanmie");
		},
		filterTarget(card, player, target) {
			return player != target && target.hasCards("he");
		},
		async content(event, trigger, player) {
			const target = event.target;
			let result = await target.modedDiscard({ cards: target.getCards("he") }).forResult();
			if (!result?.bool || !result.cards?.length) {
				return;
			}
			result = await target.draw({ num: result.cards.length }).forResult();
			let cards = result?.cards;
			if (!cards?.length) {
				return;
			}
			const hs = target.getCards("h");
			if (!hs.length) {
				return;
			}
			await target.showCards(cards.filter(i => hs.includes(i)));
			cards = target.getDiscardableCards(target, "he", card => get.type(card) != "basic" && cards.includes(card));
			if (cards.length) {
				const result = await player
					.chooseBool()
					.set("createDialog", [`###湮灭###是否令${get.translation(target)}弃置非基本牌并受到${cards.length}点伤害？`, cards])
					.set("ai", (event, player) => get.damageEffect(event.target, player, player) > 0)
					.forResult();
				if (result.bool) {
					await target.discard(cards);
					await target.damage(cards.length);
				}
			}
		},
		ai: {
			order: 8,
			expose: 0.3,
			threaten: 1.8,
			result: {
				target(player, target) {
					return -target.countCards("h") - 1;
				},
			},
		},
	},
	jlsg_shunshi: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			target: "useCardToTarget",
		},
		filter(event, player) {
			return event.player != player && ["basic", "trick"].includes(get.type(event.card)) && event.targets.length == 1 && game.hasPlayer(p => p != player);
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###${get.prompt(event.skill)}###令至多三名其他角色也成为此牌${get.translation(trigger.card)}的目标`, [1, 3])
				.set("filterTarget", (card, player, target) => {
					if (player == target) {
						return false;
					}
					const trigger = get.event().getParent().getTrigger();
					if (game.checkMod(trigger.card, trigger.player, target, "unchanged", "playerEnabled", trigger.player) == false) {
						return false;
					}
					if (game.checkMod(trigger.card, trigger.player, target, "unchanged", "targetEnabled", target) == false) {
						return false;
					}
					return true;
				})
				.set("ai", target => {
					const trigger = get.event().getParent().getTrigger();
					return get.effect(target, trigger.card, trigger.player, get.player());
				})
				.forResult();
		},
		async content(event, trigger, player) {
			event.targets.sortBySeat();
			game.log(event.targets, "成为了", trigger.card, "的额外目标");
			trigger.getParent().targets.addArray(event.targets);
			await player.draw(event.targets.length);
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (player == target) {
						return;
					}
					if (card.name == "tao") {
						return [1, 2];
					} else if (card.name == "sha") {
						return [1, 0.74];
					} else if (get.type(card) == "trick") {
						return [1, 0.5];
					}
				},
			},
		},
	},
	jlsg_jizhao: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			content: "mark",
		},
		trigger: {
			player: "phaseUseBegin",
		},
		filter: (event, player) => player.countCards("h"),
		async cost(event, trigger, player) {
			const hs = player.getCards("h").slice();
			const given = [],
				given_map = {};
			while (hs.length) {
				const { targets, cards } = await player
					.chooseCardTarget({
						selectCard: [1, hs.length],
						filterCard(card) {
							return get.event().hs.includes(card);
						},
						filterTarget: lib.filter.notMe,
						prompt: "激诏：是否将手牌牌分配给其他角色？",
						prompt2: "获得牌的角色获得一枚“激诏”标记",
						ai1(card) {
							const player = get.owner(card),
								hs = get.event().hs,
								given = get.event().given;
							if (!ui.selected.cards.length && get.name(card) == "du") {
								return 20;
							}
							if (ui.selected.cards.length) {
								return 0;
							}
							if (given.length && get.value(hs) < get.value(given)) {
								return 0;
							}
							const plaUseValue = player.getUseValue(card);
							if (player.hasUseTarget(card) && get.type(card) != "equip") {
								return game.hasPlayer(current => {
									if (current == player || get.attitude(player, current) < 0) {
										return false;
									}
									if (current.getUseValue(card) > plaUseValue) {
										return 10 > get.value(card);
									}
									return false;
								});
							} else if (!player.hasUseTarget(card)) {
								if (get.useful(card) < 5) {
									return game.hasPlayer(current => {
										return get.attitude(player, current) < 0 && get.value(card) < 5;
									});
								}
							}
							return 0;
						},
						ai2(target) {
							const card = ui.selected.cards[0];
							const player = get.owner(card),
								att = get.attitude(player, target);
							if (!card) {
								return 0;
							}
							if (get.name(card, player) == "du") {
								if (target.hasSkillTag("nodu")) {
									return att < 0;
								} else if (target.hasSkillTag("usedu")) {
									return att > 0;
								}
								return att < 0;
							}
							if (att > 0) {
								let add;
								if (given_map[target.playerid]?.length) {
									add = given_map[target.playerid];
								}
								if (target.hasJudge("lebu")) {
									return target.needsToDiscard(add) < 3;
								} else if (target.isTurnedOver()) {
									return get.value(card, target) >= get.value(card, player) || target.getUseValue(card) > 0;
								}
								if (target.getUseValue(card) > 0 && target.getUseValue(card) > player.getUseValue(card)) {
									if (!target.isTurnedOver() && !target.hasJudge("lebu")) {
										if (get.attitude(target, player) >= 3 && get.attitude(player, target) >= 3) {
											return 11 > get.value(card);
										}
									}
									return target.needsToDiscard(add) < 1;
								}
								return target.needsToDiscard() < 3 && 8 > get.value(card);
							} else {
								if (given_map[target.playerid]?.length) {
									return 0;
								} else if (target.hasJudge("lebu")) {
									return get.value(card, player) <= 5 && card.name != "wuxie";
								} else if (target.hasSkillTag("nogain")) {
									return get.value(card, player) <= 5;
								}
								return !get.tag(card, "damage") && !get.tag(card, "save") && !get.tag(card, "recover") && get.value(card, player) <= 5;
							}
						},
						hs: hs,
						given: given,
					})
					.forResult();
				if (!targets?.length || !cards?.length) {
					break;
				}
				player.addGaintag(cards, "jlsg_jizhao");
				const target = targets[0].playerid;
				hs.removeArray(cards);
				given.addArray(cards);
				given_map[target] ??= [];
				given_map[target].addArray(cards);
			}
			const gain_list = Object.entries(given_map)
				.map(i => [(_status.connectMode ? lib.playerOL : game.playerMap)[i[0]], i[1]])
				.sort(([a], [b]) => {
					return lib.sort.seat.apply(this, [a, b]);
				});
			event.result = {
				bool: !!gain_list.length,
				targets: gain_list.map(i => i[0]),
				cost_data: gain_list,
			};
		},
		async content(event, trigger, player) {
			const { cost_data: gain_list } = event;
			const cards = gain_list.map(i => i[1]).flat();
			player.addExpose(0.3);
			await game
				.loseAsync({
					gain_list,
					player,
					cards,
					giver: player,
					animate: "giveAuto",
				})
				.setContent(async function (event, trigger, player) {
					event.type = "gain";
					await player.lose(cards, ui.special).set("type", "gain").set("forceDie", true).set("getlx", false);
					let evt = event.getl(player);
					await game.delay(0, get.delayx(500, 500));
					for (let i = 0; i < event.gain_list.length; i++) {
						const info = event.gain_list[i];
						info[1] = info[1].filter(card => {
							return !cards.includes(card) || !player.getCards("hejsx").includes(card);
						});
						let shown = info[1].slice(0),
							hidden = [];
						for (let card of info[1]) {
							if (evt.hs.includes(card)) {
								shown.remove(card);
								hidden.push(card);
							}
						}
						if (shown.length > 0) {
							player.$give(shown, info[0]);
						}
						if (hidden.length > 0) {
							player.$giveAuto(hidden, info[0]);
						}
						info[0].addMark("jlsg_jizhao", 1);
					}
					for (let i = 0; i < event.gain_list.length; i++) {
						const info = event.gain_list[i];
						if (info[1].length > 0) {
							const next = info[0].gain(info[1]);
							next.getlx = false;
							next.giver = event.giver;
							await next;
						}
					}
				});
		},
		group: ["jlsg_jizhao_damage", "jlsg_jizhao_remove"],
		subSkill: {
			damage: {
				audio: "jlsg_jizhao",
				trigger: {
					global: "damageBegin1",
				},
				filter: event => event.source && event.source.hasMark("jlsg_jizhao"),
				prompt: event => get.prompt("jlsg_jizhao", event.source),
				prompt2: event => `移去${get.translation(event.source)}的一个“激诏”标记，并令此次伤害+1`,
				check(event, player) {
					const att = get.attitude(event.player, player);
					if (att > 0) {
						if (get.attitude(event.source, player) < 0) {
							return false;
						} else if (event.player.hasSkillTag("filterDamage", null, { player: event.source })) {
							return event.player.hp > 1;
						} else if (event.player.hasSkillTag("maixie", null, { player: event.source })) {
							return event.num + 1 < event.player.hp;
						}
					}
					return !event.player.hasSkillTag("filterDamage", null, { player: event.source }) && att < 0;
				},
				logTarget: "source",
				async content(event, trigger, player) {
					trigger.source.removeMark("jlsg_jizhao", 1);
					trigger.num++;
				},
			},
			remove: {
				audio: "jlsg_jizhao",
				trigger: {
					player: "phaseBegin",
				},
				filter: () => game.hasPlayer(current => current.hasMark("jlsg_jizhao")),
				prompt: `激诏：你可以移去场上所有角色的“激诏”标记`,
				prompt2: `这些角色失去等量体力`,
				check(event, player) {
					const targets = game.filterPlayer(current => current.hasMark("jlsg_jizhao"));
					let eff = 0;
					for (let target of targets) {
						if (get.attitude(target, player) > 0) {
							if (get.effect(target, { name: "losehp" }, player, target) > 0 && target.hp > target.countMark("jlsg_jizhao")) {
								eff += 2;
							} else {
								eff--;
							}
						} else {
							if (get.effect(target, { name: "losehp" }, player, target) > 0 && target.hp > target.countMark("jlsg_jizhao")) {
								eff--;
							} else {
								eff += 2;
							}
						}
					}
					return eff > 0;
				},
				logTarget: () => game.filterPlayer(current => current.hasMark("jlsg_jizhao")).sortBySeat(),
				async content(event, trigger, player) {
					for (let target of event.targets) {
						const num = target.countMark("jlsg_jizhao");
						target.removeMark("jlsg_jizhao", num);
						await target.loseHp(num);
					}
				},
			},
		},
	},
	jlsg_junwang: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["phaseUseBegin", "phaseUseEnd"],
		},
		filter(event, player) {
			return event.player != player && event.player.countCards("h") >= player.countCards("h") && event.player.hasGainableCards(player, "h");
		},
		logTarget: "player",
		forced: true,
		async content(event, trigger, player) {
			await trigger.player.chooseToGive(true, player, `###${get.translation(player)}对你发动了【君望】###交给其一张手牌`);
		},
	},
	jlsg_qixing: {
		audio: "ext:极略/audio/skill:1",
		mark: true,
		marktext: "星",
		intro: {
			mark(dialog, storage, player) {
				const content = player.getExpansions("jlsg_qixing");
				if (content && content.length) {
					if (player == game.me || player.isUnderControl()) {
						dialog.add(content);
					} else {
						return "共有" + get.cnNumber(content.length) + "张「星」";
					}
				}
			},
		},
		mod: {
			maxHandcard(player, num) {
				return num + player.getExpansions("jlsg_qixing").length;
			},
		},
		trigger: {
			global: "gameDrawAfter",
		},
		forced: true,
		async content(event, trigger, player) {
			player.directgain(get.cards(7));
			if (player == game.me) {
				game.addVideo("delay", null);
			}
			let num = Math.min(player.countCards("h"), 7);
			if (num == 0) {
				return;
			}
			const result = await player
				.chooseCard(`七星：选择至少${get.cnNumber(num)}张牌作为「星」`, [num, Infinity], true)
				.set("ai", function (card) {
					// 仅将高价值且对当前局势有用的牌留作「星」，返回连续分值以便优先挑最高价值牌
					const player = get.player();
					return player.hasValueTarget(card) && get.value(card, player) > 8 ? get.value(card, player) : 0;
				})
				.forResult();
			if (result.bool) {
				await player.addToExpansion(result.cards, player, "giveAuto").set("gaintag", ["jlsg_qixing"]);
			}
		},
		group: ["jlsg_qixing_phaseDraw"],
		subSkill: {
			phaseDraw: {
				trigger: {
					player: "phaseDrawAfter",
				},
				direct: true,
				filter(event, player) {
					return player.getExpansions("jlsg_qixing").length > 0 && player.countCards("h") > 0;
				},
				async content(event, trigger, player) {
					const cards = player.getExpansions("jlsg_qixing");
					if (!cards.length || !player.countCards("h")) {
						event.finish();
						return;
					}
					const result = await player
						.chooseToMove({
							prompt: "七星：是否交换“星”和手牌？",
							list: [
								[get.translation(player) + "（你）的星", cards],
								["手牌区", player.getCards("h")],
							],
							filterMove(from, to) {
								return typeof to != "number";
							},
							processAI(list) {
								const player = get.player();
								const cards = list[0][1].concat(list[1][1]).sort(function (a, b) {
									return get.value(a, player) - get.value(b, player);
								});
								const cards2 = cards.splice(0, player.getExpansions("jlsg_qixing").length);
								return [cards2, cards];
							},
						})
						.forResult();
					if (result.bool) {
						const pushs = result.moved[0],
							gains = result.moved[1];
						pushs.removeArray(player.getExpansions("jlsg_qixing"));
						gains.removeArray(player.getCards("h"));
						if (!pushs.length || pushs.length != gains.length) {
							return;
						}
						player.logSkill("jlsg_qixing", null, null, null, ["ext:极略/jlsg_qixing2.mp3"]);
						await player.addToExpansion({ cards: pushs, source: player, animate: "giveAuto", gaintag: ["jlsg_qixing"] });
						await player.gain({ cards: gains, animate: "draw" });
					}
				},
			},
		},
	},
	jlsg_kuangfeng: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			return player.getExpansions("jlsg_qixing").length;
		},
		async cost(event, trigger, player) {
			const {
				bool,
				targets,
				links: cost_data,
			} = await player
				.chooseButtonTarget({
					createDialog: [get.prompt2(event.skill), player.getExpansions("jlsg_qixing")],
					selectButton: 1,
					filterButton: lib.filter.all,
					ai1(button) {
						const player = get.player();
						if (
							!lib.jlsg.ai.aiBestTarget(
								player,
								game.filterPlayer(current => current !== player),
								"attack",
								0.5
							)
						) {
							return 0;
						}
						// 优先消耗低价值「星」，濒危时保留资源用于防守
						return (lib.jlsg.ai.aiNeedDefend(player) ? 0.3 : 1) + lib.jlsg.ai.aiSelfDiscardScore(button, player) / 100;
					},
					selectTarget: 1,
					filterTarget: lib.filter.all,
					ai2(target) {
						const player = get.player();
						if (target === player || target.hasSkillTag("nofire")) {
							return 0;
						}
						return Math.max(0, lib.jlsg.ai.aiTargetScore(player, target, "attack"));
					},
				})
				.forResult();
			event.result = {
				bool: bool && targets?.length && cost_data?.length,
				targets: targets?.sortBySeat(),
				cost_data: cost_data,
			};
		},
		async content(event, trigger, player) {
			const { targets, cost_data: cards } = event;
			targets.forEach(target => {
				target.addAdditionalSkill(`jlsg_kuangfeng_${player.playerid}`, "jlsg_kuangfeng_2");
				target.markAuto("jlsg_kuangfeng_2", [player]);
			});
			player.addSkill("jlsg_kuangfeng_3", { player: "phaseBeginStart" });
			await player.loseToDiscardpile(cards);
		},
		subSkill: {
			2: {
				charlotte: true,
				intro: {
					content(storage) {
						return `共有${storage.length}枚标记`;
					},
				},
				ai: {
					effect: {
						target(card, player, target) {
							let mark = target.countMark("jlsg_kuangfeng_2");
							if (get.tag(card, "damage")) {
								if (get.tag(card, "fireDamage")) {
									return 1 + mark / 10;
								}
								if (get.tag(card, "thunderDamage") && player.hasSkill("jlsg_kuangfeng") && player.hasSkill("jlsg_qixing")) {
									return [1, 0, 1, 1];
								}
								if (!get.tag(card, "natureDamage")) {
									return [1, 0, 1, mark / 5];
								}
							}
						},
					},
				},
			},
			3: {
				charlotte: true,
				onremove(player) {
					game.countPlayer2(current => {
						if (current.getStorage("jlsg_kuangfeng_2").includes(player)) {
							current.unmarkAuto("jlsg_kuangfeng_2", player);
							current.removeAdditionalSkill(`jlsg_kuangfeng_${player.playerid}`);
						}
					}, true);
				},
				trigger: {
					global: "damageBegin1", //极略的超前时机
				},
				filter(event, player) {
					if (game.hasNature(event) && !game.hasNature(event, "fire") && !game.hasNature(event, "thunder")) {
						return false;
					}
					return event.player.hasMark("jlsg_kuangfeng_2") && event.player.getStorage("jlsg_kuangfeng_2").includes(player);
				},
				forced: true,
				logTarget: "player",
				async content(event, trigger, player) {
					if (game.hasNature(trigger)) {
						if (game.hasNature(trigger, "fire")) {
							trigger.num += trigger.player.countMark("jlsg_kuangfeng_2");
						}
						if (game.hasNature(trigger, "thunder")) {
							if (!player.hasSkill("jlsg_qixing")) {
								return;
							}
							let cards = get.cards(1, true);
							if (cards?.length) {
								game.log(player, "将牌堆顶的一张牌置入「星」");
								await player.addToExpansion({ cards, animate: "draw", gaintag: ["jlsg_qixing"] });
							}
						}
					} else {
						await player.draw(trigger.player.countMark("jlsg_kuangfeng_2"));
					}
				},
			},
		},
		ai: {
			combo: "jlsg_qixing",
		},
	},
	jlsg_dawu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		priority: 1,
		filter(event, player) {
			return player.getExpansions("jlsg_qixing").length;
		},
		async cost(event, trigger, player) {
			const {
				bool,
				targets,
				links: cost_data,
			} = await player
				.chooseButtonTarget({
					createDialog: [get.prompt2(event.skill), player.getExpansions("jlsg_qixing")],
					complexSelect: true,
					selectButton: [1, game.countPlayer()],
					ai1(button) {
						const { player, allUse } = get.event();
						const targets = game.filterPlayer(target => {
							if (target.isMin() || target.hasSkill("biantian2") || target.hasSkill("dawu2") || target.hasSkill("jlsg_dawu_effect")) {
								return false;
							}
							if (get.attitude(player, target) < 4) {
								return false;
							}
							if (target.hp > 2 && (target.isHealthy() || target.hasSkillTag("maixie"))) {
								return false;
							}
							return allUse || target.hp == 1 || (target.hp == 2 && target.countCards("he") <= 2);
						});
						if (ui.selected.buttons.length < targets.length) {
							// 优先消耗低价值「星」保护最危急的队友
							return 1 + lib.jlsg.ai.aiSelfDiscardScore(button, player) / 100;
						}
						return 0;
					},
					selectTarget() {
						return ui.selected.buttons.length;
					},
					ai2(target) {
						const { player, allUse } = get.event();
						if (target.isMin() || target.hasSkill("biantian2") || target.hasSkill("dawu2") || target.hasSkill("jlsg_dawu_effect")) {
							return -1;
						}
						const att = get.attitude(player, target);
						if (att < 4 || (target.hp > 2 && (target.isHealthy() || target.hasSkillTag("maixie")))) {
							return -1;
						}
						if (!(allUse || target.hp == 1 || (target.hp == 2 && target.countCards("he") <= 2))) {
							return -1;
						}
						return att + lib.jlsg.ai.aiAidScore(player, target, "recover") + (target.hp == 1 ? 3 : 0) - target.countCards("he") * 0.2;
					},
				})
				.set("allUse", player.getExpansions("jlsg_qixing").length >= game.countPlayer(current => get.attitude(player, current) > 4) * 2)
				.forResult();
			event.result = {
				bool: bool && targets?.length && cost_data?.length,
				targets: targets?.sortBySeat(),
				cost_data: cost_data,
			};
		},
		async content(event, trigger, player) {
			const { targets, cost_data: cards } = event;
			targets.forEach(target => {
				target.addAdditionalSkill(`jlsg_dawu_${player.playerid}`, "jlsg_dawu_2");
				target.markAuto("jlsg_dawu_2", [player]);
			});
			player.addTempSkill("jlsg_dawu_3", { player: "phaseBeginStart" });
			await player.loseToDiscardpile(cards);
		},
		subSkill: {
			2: {
				charlotte: true,
				intro: {
					content(storage) {
						return `共有${storage.length}枚标记`;
					},
				},
				ai: {
					nofire: true,
					nodamage: true,
					effect: {
						target(card, player, target, current) {
							if (player.hasSkillTag("jueqing")) {
								return;
							}
							if (get.tag(card, "damage") && !get.tag(card, "thunderDamage")) {
								return [0, 1];
							}
						},
					},
				},
			},
			3: {
				charlotte: true,
				onremove(player) {
					game.countPlayer2(current => {
						if (current.getStorage("jlsg_dawu_2").includes(player)) {
							current.unmarkAuto("jlsg_dawu_2", [player]);
							current.removeAdditionalSkill(`jlsg_dawu_${player.playerid}`);
						}
					}, true);
				},
				trigger: {
					global: "damageBegin2", //极略的神奇超前时机
				},
				filter(event, player) {
					return !event.hasNature("thunder") && event.player.getStorage("jlsg_dawu_2").includes(player);
				},
				forced: true,
				logTarget: "player",
				async content(event, trigger, player) {
					trigger.cancel();
					await trigger.player.draw(1);
				},
			},
		},
		ai: {
			combo: "jlsg_qixing",
		},
	},
	jlsg_yaozhi: {
		unique: true,
		audio: "ext:极略/audio/skill:2",
		init(player, skill) {
			player.setStorage(skill, {}, true);
		},
		enable: "phaseUse",
		usable: 1,
		async content(event, trigger, player) {
			await player.draw(1);
			const evt = event.getParent(2);
			const characterList = lib.jlsg.characterList.slice().randomSort();
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				characterList.removeArray(get.nameList(current));
			}
			const storage = player.getStorage("jlsg_yaozhi", {}),
				list = {};
			let packList = ["jlsg_sr", "jlsg_sk", "jlsg_soul"];
			for (let name of characterList) {
				if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1 || name.startsWith("jlsgsoul_sp_")) {
					continue;
				} else if (game.getExtensionConfig("极略", "jlsgsoul_sp_zhugeliang") == "false" && packList.every(pack => !(name in lib.characterPack[pack]))) {
					continue;
				} else if (Object.keys(list).some(i => get.translation(i) == get.translation(name))) {
					//防重名
					continue;
				}
				let skills = get.character(name).skills,
					record = Object.values(list).flat();
				searchSKill: for (let skill of skills) {
					if (lib.jlsg.skillDisabled(skill, player)) {
						continue;
					} else if (Object.values(storage).flat().includes(skill) || record.includes(skill)) {
						continue;
					} else if (get.is.locked(skill, player)) {
						continue;
					}
					let translation = lib.translate[skill + "_info"];
					if (translation && translation.indexOf("当你于出牌阶段") != -1 && translation.indexOf("当你于出牌阶段外") == -1) {
						if (!list[name]) {
							list[name] = [];
						}
						list[name].add(skill);
						continue;
					}
					const skills2 = game.expandSkills([skill]);
					for (let skill2 of skills2) {
						let info = get.info(skill2);
						if (get.is.zhuanhuanji(skill2, player)) {
							continue;
						} else if (!info.enable || info.charlotte || info.juexingji || info.hiddenSkill || info.dutySkill) {
							continue;
						}
						if (info.enable == "phaseUse" || (Array.isArray(info.enable) && info.enable.includes("phaseUse")) || info.enable == "chooseToUse" || (Array.isArray(info.enable) && info.enable.includes("chooseToUse"))) {
							if (info.ai?.notemp || info.ai?.neg) {
								continue;
							} else if (info.init || info.onChooseToUse) {
								continue;
							}
							if (info.filter) {
								try {
									const bool = info.filter(evt, player);
									if (!bool) {
										continue;
									}
								} catch (e) {
									continue;
								}
							} else if (info.viewAs && typeof info.viewAs != "function") {
								try {
									if (evt.filterCard && !evt.filterCard(info.viewAs, player, evt)) {
										continue;
									}
									if (info.viewAsFilter && info.viewAsFilter(player) == false) {
										continue;
									}
								} catch (e) {
									continue;
								}
							}
							if (!list[name]) {
								list[name] = [];
							}
							list[name].add(skill);
							break searchSKill;
						}
					}
				}
				if (Object.keys(list).length > 2) {
					break;
				}
			}
			if (!Object.keys(list).length) {
				return;
			}
			const result = await player
				.chooseControl(Object.values(list).flat())
				.set("dialog", ["请选择要发动的技能", [Object.keys(list), "character"]])
				.set("ai", function () {
					const controls = get.event().controls,
						player = get.player();
					let best = controls[0],
						score = -Infinity;
					for (const control of controls) {
						const val = lib.jlsg.ai.aiSkillValue(control, player);
						if (val > score) {
							score = val;
							best = control;
						}
					}
					return best;
				})
				.forResult();
			if (!result.control || result.control == "cancel2") {
				return;
			}
			const control = result.control;
			const flashName = Object.entries(list).find(i => i[1].includes(control))[0];
			player.flashAvatar(null, flashName);
			if (!storage[flashName]) {
				storage[flashName] = [];
			}
			storage[flashName].add(control);
			player.setStorage(event.name, storage, true);
			await player.addTempSkills(control, ["phaseAnyEnd", "phaseAfter", "phaseBeforeStart"]);
			//player.addTempSkill("jlsg_yaozhi_temp", "phaseUseEnd");
			//player.markAuto("jlsg_yaozhi_temp", [control]);
		},
		ai: {
			order: 10,
			result: {
				player: 1,
			},
		},
		group: "jlsg_yaozhi_tri",
		subSkill: {
			tri: {
				trigger: {
					player: ["phaseBegin", "phaseZhunbeiBegin", "damageEnd", "phaseJieshuBegin"],
				},
				filter(event, player, name) {
					if (name == "phaseBegin") {
						return event.getRand("jlsg_yaozhi") >= 0.5;
					} else if (name == "phaseZhunbeiBegin") {
						const map = event.getParent("phase")?._rand_map || {};
						if (!("jlsg_yaozhi" in map)) {
							return true;
						}
						return event.getParent("phase").getRand("jlsg_yaozhi") < 0.5;
					}
					return true;
				},
				frequent: true,
				async content(event, trigger, player) {
					await player.draw();
					const characterList = lib.jlsg.characterList.slice().randomSort();
					for (const current of game.filterPlayer2(() => true, undefined, true)) {
						characterList.removeArray(get.nameList(current));
					}
					const storage = player.getStorage("jlsg_yaozhi", {}),
						list = {};
					let packList = ["jlsg_sr", "jlsg_sk", "jlsg_soul"];
					for (let name of characterList) {
						if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1 || name.startsWith("jlsgsoul_sp_")) {
							continue;
						} else if (game.getExtensionConfig("极略", "jlsgsoul_sp_zhugeliang") == "false" && packList.every(pack => !(name in lib.characterPack[pack]))) {
							continue;
						} else if (Object.keys(list).some(i => get.translation(i) == get.translation(name))) {
							//防重名
							continue;
						}
						let skills = get.character(name).skills,
							record = Object.values(list).flat();
						searchSKill: for (let skill of skills) {
							if (lib.jlsg.skillDisabled(skill, player)) {
								continue;
							} else if (Object.values(storage).flat().includes(skill) || record.includes(skill)) {
								continue;
							} else if (record.some(i => get.translation(i) == get.translation(skill))) {
								//防技能重名
								continue;
							}
							const skills2 = game.expandSkills([skill]);
							for (let skill2 of skills2) {
								const info = lib.skill[skill2];
								if (!info.trigger || !info.trigger.player || info.silent || info.juexingji || info.zhuanhuanji || info.hiddenSkill || info.dutySkill) {
									continue;
								}
								if (info.trigger.player == event.triggername || (Array.isArray(info.trigger.player) && info.trigger.player.includes(event.triggername))) {
									if (info.ai?.notemp || info.ai?.neg) {
										continue;
									} else if (info.init) {
										continue;
									}
									if (info.filter) {
										let indexedData;
										if (typeof info.getIndex === "function") {
											indexedData = info.getIndex(trigger, trigger.player, event.triggername);
											if (Array.isArray(indexedData)) {
												if (
													!indexedData.some(target => {
														try {
															const bool = info.filter(trigger, trigger.player, event.triggername, target);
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
													const bool = info.filter(trigger, trigger.player, event.triggername, true);
													if (!bool) {
														continue;
													}
												} catch (e) {
													continue;
												}
											}
										} else {
											try {
												const bool = info.filter(trigger, trigger.player, event.triggername, true);
												if (!bool) {
													continue;
												}
											} catch (e) {
												continue;
											}
										}
									}
									if (!list[name]) {
										list[name] = [];
									}
									list[name].add(skill);
									break searchSKill;
								}
							}
						}
						if (Object.keys(list).length > 2) {
							break;
						}
					}
					if (!Object.keys(list).length) {
						return;
					}
					const result = await player
						.chooseControl(Object.values(list).flat())
						.set("dialog", ["妖智", "请选择要发动的技能", [Object.keys(list), "character"]])
						.set("ai", function () {
							const controls = get.event().controls,
								player = get.player();
							let best = controls[0],
								score = -Infinity;
							for (const control of controls) {
								const val = lib.jlsg.ai.aiSkillValue(control, player);
								if (val > score) {
									score = val;
									best = control;
								}
							}
							return best;
						})
						.forResult();
					if (!result.control || result.control == "cancel2") {
						return;
					}
					const control = result.control;
					const flashName = Object.entries(list).find(i => i[1].includes(control))[0];
					player.flashAvatar(null, flashName);
					if (!storage[flashName]) {
						storage[flashName] = [];
					}
					storage[flashName].add(control);
					player.setStorage("jlsg_yaozhi", storage, true);
					await player.addTempSkills(control, ["phaseAnyEnd", "phaseAfter", "phaseBeforeStart"]);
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
			/*
			temp: {
				charlotte: true,
				trigger: {
					player: ["useSkill", "logSkillBegin"],
				},
				filter(event, player) {
					let info = get.info(event.skill);
					if (info && info.charlotte) {
						return false;
					}
					let skill = get.sourceSkillFor(event);
					return player.hasStorage("jlsg_yaozhi_temp", skill);
				},
				direct: true,
				firstDo: true,
				priority: Infinity,
				async content(event, trigger, player) {
					let skill = get.sourceSkillFor(trigger);
					player.removeSkill(skill);
					player.unmarkAuto("jlsg_yaozhi_temp", [skill]);
				},
			},
			*/
		},
	},
	jlsg_xingyun: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseEnd",
		},
		forced: true,
		async content(event, trigger, player) {
			await player.loseMaxHp();
			const list = game.getAllGlobalHistory("everything", evt => evt.name === "changeSkills" && evt.player === player && evt.addSkill.length).flatMap(evt => evt.addSkill);
			const storage = player.getStorage("jlsg_yaozhi", {});
			const list2 = Object.values(storage).flat();
			for (const skill of list) {
				if (list2.includes(skill)) {
					continue;
				}
				let defaultName = _status.skillOwner[skill] || "shibing";
				if ("clanSkill" in get.info(skill)) {
					let name = get.nameList(player).find(name => {
						return get.character(name, 3).includes(skill);
					});
					defaultName = name || defaultName;
				}
				storage[defaultName] ??= [];
				storage[defaultName].add(skill);
			}
			for (let name in storage) {
				const skills = storage[name].filter(skill => !player.hasSkill(skill, null, false, false));
				storage[name] = skills;
				if (!skills.length) {
					delete storage[name];
				}
			}
			if (!Object.keys(storage).length) {
				game.log("但是没有可获得的技能");
				return;
			}
			let dialog, id;
			const finish = (dialog, id) => {
				if (player.isOnline2() && id) {
					player.send("closeDialog", id);
				}
				dialog?.close();
				delete _status.noclearcountdown;
				if (!_status.noclearcountdown) {
					game.stopCountChoose();
				}
			};
			_status.noclearcountdown = true;
			try {
				id = lib.status.videoId++;
				const prompt = `星陨：请选择获得一个技能`;
				if (player.isOnline2()) {
					player.send(
						(cards, prompt, id, name) => {
							const dialog = ui.create.dialog(prompt, [cards, get.info(name).$createButton]);
							dialog.videoId = id;
						},
						Object.entries(storage),
						prompt,
						id,
						event.name
					);
				}
				dialog = ui.create.dialog(prompt, [Object.entries(storage), get.info(event.name).$createButton]);
				dialog.videoId = id;
				if (!event.isMine()) {
					dialog.style.display = "none";
				}
				const buttons = dialog.content.querySelector(".buttons");
				const array = dialog.buttons.filter(item => !item.classList.contains("nodisplay") && item.style.display !== "none");
				const groups = array
					.map(i => get.character(i.link).group)
					.unique()
					.sort((a, b) => {
						const getNum = g => (lib.group.includes(g) ? lib.group.indexOf(g) : lib.group.length);
						return getNum(a) - getNum(b);
					});
				if (groups.length > 1) {
					dialog.style.bottom = parseInt(dialog.style.top || "0", 10) + (get.is.phoneLayout() ? 230 : 220) + "px";
					dialog.addPagination({
						data: array,
						totalPageCount: groups.length,
						container: dialog.content,
						insertAfter: buttons,
						onPageChange(state) {
							const { pageNumber, data, pageElement } = state;
							const { groups } = pageElement;
							data.forEach(item => {
								item.classList[
									(() => {
										const group = get.character(item.link).group;
										return groups.indexOf(group) + 1 === pageNumber;
									})()
										? "remove"
										: "add"
								]("nodisplay");
							});
							ui.update();
						},
						pageLimitForCN: ["←", "→"],
						pageNumberForCN: groups.map(i => {
							const isChineseChar = char => {
								const regex = /[\u4e00-\u9fff\u3400-\u4dbf\ud840-\ud86f\udc00-\udfff\ud870-\ud87f\udc00-\udfff\ud880-\ud88f\udc00-\udfff\ud890-\ud8af\udc00-\udfff\ud8b0-\ud8bf\udc00-\udfff\ud8c0-\ud8df\udc00-\udfff\ud8e0-\ud8ff\udc00-\udfff\ud900-\ud91f\udc00-\udfff\ud920-\ud93f\udc00-\udfff\ud940-\ud97f\udc00-\udfff\ud980-\ud9bf\udc00-\udfff\ud9c0-\ud9ff\udc00-\udfff]/u;
								return regex.test(char);
							}; //友情提醒：regex为基本汉字区间到扩展G区的Unicode范围的正则表达式，非加密/混淆
							const str = get.plainText(lib.translate[i + "2"] || lib.translate[i] || "无");
							return isChineseChar(str.slice(0, 1)) ? str.slice(0, 1) : str;
						}),
						changePageEvent: "click",
						pageElement: { groups: groups },
					});
				}
				let timeout = 0;
				while (timeout < 50) {
					const next = player.chooseButton(true).set("dialog", id);
					next.set("ai", ({ link }) => {
						const { player, cond } = get.event();
						const storage = player.getStorage("jlsg_yaozhi", {});
						let skills = Object.values(storage).flat();
						skills.sort((a, b) => get.skillRank(b, cond) - get.skillRank(a, cond));
						let name = Object.keys(storage).find(i => storage[i].includes(skills[0]));
						return name == link;
					});
					next.set("cond", event.triggername);

					const result = await next.forResult();
					if (!result?.bool || !result.links?.length) {
						timeout++;
						continue;
					}
					const name = result?.links?.[0],
						func = function (card, id) {
							const dialog = get.idDialog(id);
							if (dialog) {
								//禁止翻页
								const paginationInstance = dialog.paginationMap?.get(dialog.content.querySelector(".buttons"));
								if (paginationInstance?.state) {
									paginationInstance.state.pageRefuseChanged = true;
								}
								for (let i = 0; i < dialog.buttons.length; i++) {
									if (dialog.buttons[i].link == card) {
										dialog.buttons[i].classList.add("selectedx");
									} else {
										dialog.buttons[i].classList.add("unselectable");
									}
								}
							}
						};
					if (player.isOnline2()) {
						player.send(func, name, id);
					} else if (event.isMine()) {
						func(name, id);
					}
					const result2 = await player
						.chooseControl(storage[name], "返回")
						.set("ai", () => {
							const { cond, controls } = get.event(),
								player = get.player();
							let best = controls[0],
								score = -Infinity;
							for (const control of controls) {
								const val = get.skillRank(control, cond) + lib.jlsg.ai.aiSkillValue(control, player);
								if (val > score) {
									score = val;
									best = control;
								}
							}
							return best;
						})
						.set("cond", event.triggername)
						.forResult();
					const control = result2.control;
					if (control === "返回") {
						const func2 = function (card, id) {
							const dialog = get.idDialog(id);
							if (dialog) {
								//允许翻页
								const paginationInstance = dialog.paginationMap?.get(dialog.content.querySelector(".buttons"));
								if (paginationInstance?.state) {
									paginationInstance.state.pageRefuseChanged = false;
								}
								for (let i = 0; i < dialog.buttons.length; i++) {
									dialog.buttons[i].classList.remove("selectedx");
									dialog.buttons[i].classList.remove("unselectable");
								}
							}
						};
						if (player.isOnline2()) {
							player.send(func2, name, id);
						} else if (event.isMine()) {
							func2(name, id);
						}
					} else {
						finish(dialog, id);
						await player.addSkills([control]);
						return;
					}
				}
			} catch (e) {
			} finally {
				finish(dialog, id);
			}
		},
		$createButton(item, type, position, noclick, node) {
			const [name, skills] = item;
			node = ui.create.buttonPresets.character(name, "character", position, noclick);
			const info = get.character(name);
			if (skills.length) {
				const skillstr = skills.map(i => `[${get.translation(i)}]`).join("<br>");
				const skillnode = ui.create.caption(`<div class="text" data-nature=${get.groupnature(info.group, "raw")}m style="font-family: ${lib.config.name_font || "xinwei"},xinwei">${skillstr}</div>`, node);
				skillnode.style.left = "2px";
				skillnode.style.bottom = "2px";
			}
			node.link = name;
			node._customintro = function (uiintro, evt) {
				const character = node.link,
					characterInfo = get.character(node.link);
				let capt = get.translation(character);
				if (characterInfo) {
					capt += `&nbsp;&nbsp;${get.translation(characterInfo.sex)}`;
					let charactergroup;
					const charactergroups = get.is.double(character, true);
					if (charactergroups) {
						charactergroup = charactergroups.map(i => get.translation(i)).join("/");
					} else {
						charactergroup = get.translation(characterInfo.group);
					}
					capt += `&nbsp;&nbsp;${charactergroup}`;
				}
				uiintro.add(capt);

				if (lib.characterTitle[node.link]) {
					uiintro.addText(get.colorspan(lib.characterTitle[node.link]));
				}
				for (let i = 0; i < skills.length; i++) {
					if (lib.translate[skills[i] + "_info"]) {
						let translation = lib.translate[skills[i] + "_ab"] || get.translation(skills[i]).slice(0, 2);
						if (lib.skill[skills[i]] && lib.skill[skills[i]].nobracket) {
							uiintro.add('<div><div class="skilln">' + get.translation(skills[i]) + "</div><div>" + get.skillInfoTranslation(skills[i]) + "</div></div>");
						} else {
							uiintro.add('<div><div class="skill">〖' + translation + "〗</div><div>" + get.skillInfoTranslation(skills[i]) + "</div></div>");
						}
						if (lib.translate[skills[i] + "_append"]) {
							uiintro._place_text = uiintro.add('<div class="text">' + lib.translate[skills[i] + "_append"] + "</div>");
						}
					}
				}
			};
			return node;
		},
		ai: {
			halfneg: true,
		},
	},
	jlsg_jilve: {
		audio: "ext:极略/audio/skill:3",
		trigger: {
			player: "useCardAfter",
		},
		forced: true,
		async content(event, trigger, player) {
			await player.draw({ num: 1 });
		},
	},
	jlsg_tongtian: {
		audio: "ext:极略/audio/skill:1",
		unique: true,
		limited: true,
		skillAnimation: true,
		mark: true,
		marktext: "通",
		intro: { content: "limited" },
		derivation: ["jlsg_tongtian_fankui", "jlsg_tongtian_guanxing", "jlsg_tongtian_wansha", "jlsg_tongtian_zhiheng"],
		enable: "phaseUse",
		prompt: "通天：摸四张牌并弃置任意张花色各不相同的牌，获得各花色的技能。",
		async content(event, trigger, player) {
			player.awakenSkill("jlsg_tongtian");
			await player.draw(4);
			const result = await player
				.chooseToDiscard("弃置任意张花色各不相同的牌，获得各花色的技能。", [1, 4], "he")
				.set("complexCard", true)
				.set("filterCard", (card, player) => {
					let suit = get.suit(card, player);
					return !ui.selected.cards.map(card => get.suit(card, player)).includes(suit);
				})
				.set("ai", card => {
					const player = get.player();
					if (get.suit(card, player) == "none") {
						return -114514;
					}
					return lib.jlsg.ai.aiSpendCardScore(card, player);
				})
				.forResult();
			if (!result.bool || !result.cards || !result.cards.length) {
				return;
			}
			const storage = result.cards.map(card => get.suit(card, player)),
				skillList = get.info(event.name).derivation,
				suits = ["spade", "heart", "club", "diamond"];
			let skills = [];
			for (let i in suits) {
				if (storage.includes(suits[i])) {
					skills.add(skillList[i]);
				}
			}
			if (skills.length) {
				await player.addSkills(skills);
			}
		},
		ai: {
			order: 6,
			result: {
				player(player) {
					const cards = player.getCards("he"),
						suits = [];
					for (let i = 0; i < cards.length; i++) {
						if (!suits.includes(get.suit(cards[i]))) {
							suits.push(get.suit(cards[i]));
						}
					}
					// 濒危/缺牌时优先摸四张，否则按可获得的技能花色数决定是否消耗资源
					if (lib.jlsg.ai.aiNeedDefend(player) || (player.hp < 3 && player.countCards("he") < 4)) {
						return 1.5 + suits.length * 0.5;
					}
					if (suits.length < 3) {
						return -1;
					}
					return suits.length;
				},
			},
		},
		subSkill: {
			fankui: {
				audio: "ext:极略/audio/skill:true",
				inherit: "fankui",
			},
			guanxing: {
				audio: "ext:极略/audio/skill:true",
				inherit: "guanxing",
			},
			wansha: {
				audio: "ext:极略/audio/skill:true",
				inherit: "wansha",
				global: "jlsg_tongtian_wansha2",
			},
			wansha2: {
				mod: {
					cardSavable(card, player) {
						if (["tao", "jlsgqs_mei"].includes(card.name) && _status.currentPhase?.isIn() && _status.currentPhase.hasSkill("jlsg_tongtian_wansha") && _status.currentPhase != player) {
							if (!player.isDying()) {
								return false;
							}
						}
					},
					cardEnabled(card, player) {
						if (["tao", "jlsgqs_mei"].includes(card.name) && _status.currentPhase?.isIn() && _status.currentPhase.hasSkill("jlsg_tongtian_wansha") && _status.currentPhase != player) {
							if (!player.isDying()) {
								return false;
							}
						}
					},
				},
			},
			zhiheng: {
				audio: "ext:极略/audio/skill:true",
				inherit: "zhiheng",
			},
		},
	},
	jlsg_jieyan: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "useCardToBefore",
		},
		filter(event, player) {
			return player.hasDiscardableCards(player, "h") && (get.type(event.card) == "trick" || event.card.name == "sha") && get.color(event.card) == "red" && event.targets.length == 1;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt(event.skill, trigger.target),
					ai(card) {
						const { check } = get.event();
						return check ? lib.jlsg.ai.aiSpendCardScore(card, get.player()) : 0;
					},
					logSkill: [event.skill, [trigger.target]],
					chooseonly: true,
					check: lib.jlsg.ai.aiShouldTrigger(player, get.damageEffect(trigger.target, player, player, "fire") - get.effect(trigger.target, trigger.card, trigger.player, player), 1.5),
				})
				.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			await player.discard(event.cards);
			trigger.cancel();
			await trigger.target.damage({ nature: "fire" });
		},
		ai: {
			expose: 0.2,
			fireattack: true,
		},
	},
	jlsg_fenying: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "damageEnd",
		},
		filter(event, player) {
			return game.hasNature(event, "fire");
		},
		frequent: "check",
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) > 0 && player.hasDiscardableCards(player, "h");
		},
		async content(event, trigger, player) {
			await player.draw();
			if (!player.hasDiscardableCards(player, "h")) {
				return;
			}
			let cnt = player.getHistory("useSkill", e => e.skill == event.name).length;
			const result = await player
				.chooseCardTarget({
					prompt: get.prompt(event.name),
					prompt2: `弃置${get.cnNumber(cnt)}张牌并对一名角色造成${get.cnNumber(cnt)}点火焰伤害`,
					position: "he",
					selectCard: [cnt, cnt],
					filterCard: lib.filter.cardDiscardable,
					ai1(card) {
						return lib.jlsg.ai.aiSpendCardScore(card, get.player());
					},
					filterTarget(card, player, target) {
						const { source } = get.event();
						if (!source?.isIn()) {
							return false;
						} else if (target === source) {
							return true;
						}
						let dis = get.distance(target, source);
						return !game.hasPlayer(cur => cur !== target && cur !== source && get.distance(cur, source) < dis);
					},
					ai2(target) {
						return Math.max(0, lib.jlsg.ai.aiOffenseScore(get.player(), target, get.event().cnt || 1, "fire"));
					},
				})
				.set("cnt", cnt)
				.set("source", trigger.player)
				.forResult();
			if (result?.bool && result.cards?.length && result.targets?.length) {
				await player.discard(result.cards);
				player.line(result.targets[0], "red");
				await result.targets[0].damage({ num: cnt, nature: "fire" });
			}
		},
		ai: {
			effect: {
				player(card, player, target) {
					if (player.hasSkillTag("jueqing", false, target)) {
						return;
					} else if (get.is.damageCard(card) && get.tag(card, "fireDamage")) {
						return [1, 1];
					}
				},
			},
		},
	},
	jlsg_kuangbao: {
		marktext: "暴",
		intro: {
			content: "共有#个标记",
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: ["enterGame", "damageEnd"],
			source: "damageSource",
			global: "phaseBefore",
		},
		filter(event, player) {
			if (event.name === "damage") {
				return event.num > 0;
			}
			return event.name != "phase" || game.phaseNumber == 0;
		},
		forced: true,
		async content(event, trigger, player) {
			if (trigger.name !== "damage") {
				player.addMark(event.name, 2);
			} else {
				let num = trigger.num;
				if (event.triggername === "damageSource" && player.hasSkill("jlsg_wuqian") && player.countMark("jlsg_kuangbao") > 3) {
					num++;
				}
				player.addMark("jlsg_kuangbao", num);
				if (event.triggername === "damageEnd" && trigger.player == player) {
					await player.draw(2);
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
						} else if (!target.hasFriend()) {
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
						} else if (target.hp == 3) {
							return [1, num * 1.5];
						} else if (target.hp == 2) {
							return [1, num * 0.5];
						}
					}
				},
			},
		},
	},
	jlsg_wumou: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "useCard",
		},
		filter(event) {
			return get.type(event.card) == "trick";
		},
		locked: true,
		async cost(event, trigger, player) {
			let result;
			if (player.hasMark("jlsg_kuangbao")) {
				result = await player
					.chooseControlList({
						prompt: `###${get.translation(event.skill)}：选择一项###然后${get.translation(trigger.card)}不能被【无懈可击】响应`,
						list: ["弃置一枚「暴」标记", "受到一点无来源伤害"],
						forced: true,
						ai(event, player) {
							const marks = player.countMark("jlsg_kuangbao"),
								tao = player.countCards("h", "tao");
							// 濒危或无桃时优先弃标记抵伤；「暴」为4枚时保留以维持无双/神击
							if (player.hp <= 2 || (player.hp == 3 && !tao)) {
								return 0;
							}
							const safe = player.hp >= 4 || (player.hp == 3 && tao > 0);
							if (marks <= 4 && player.hasSkill("wushuang")) {
								return safe ? 1 : 0;
							}
							return marks > 6 || !safe ? 0 : 1;
						},
					})
					.forResult();
				if (typeof result?.index === "number") {
					result.bool = true;
					result.cost_data = result.index;
				}
			} else {
				result = { bool: true, cost_data: 1 };
			}
			event.result = result;
		},
		async content(event, trigger, player) {
			const choice = event.cost_data;
			if (choice == 0) {
				player.removeMark("jlsg_kuangbao", 1);
			} else {
				await player.damage("nosource");
			}
			trigger.nowuxie = true;
		},
		ai: {
			halfneg: true,
		},
	},
	jlsg_wuqian: {
		derivation: ["wushuang", "jlsgsy_shenji"],
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: ["addMark", "removeMark"],
		},
		filter(event, player) {
			if (event.markName !== "jlsg_kuangbao") {
				return false;
			}
			if (player.countMark("jlsg_kuangbao") > 3) {
				return !player.hasSkill("wushuang") || !player.hasSkill("jlsgsy_shenji");
			}
			return player.additionalSkills["jlsg_wuqian"] && player.additionalSkills["jlsg_wuqian"].length;
		},
		forced: true,
		async content(event, trigger, player) {
			if (player.countMark("jlsg_kuangbao") > 3) {
				await player.addAdditionalSkills("jlsg_wuqian", ["wushuang", "jlsgsy_shenji"]);
				player.update();
			} else {
				await player.removeAdditionalSkills("jlsg_wuqian");
			}
		},
		ai: {
			result: {
				player(player) {
					if (player.countCards("h", "juedou") > 0) {
						return 2;
					}
					let ph = player.getCards("h");
					let num = 0;
					for (let i = 0; i < ph.length; i++) {
						if (get.tag(ph[i], "damage")) {
							num++;
						}
					}
					if (num > 1) {
						return num;
					}
					return 0;
				},
			},
		},
	},
	jlsg_shenfen: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		filter(event, player) {
			return player.countMark("jlsg_kuangbao") >= 6 && !player.hasSkill("jlsg_shenfen_ban");
		},
		selectTarget: -1,
		filterTarget: lib.filter.notMe,
		skillAnimation: true,
		animationColor: "metal",
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			player.removeMark("jlsg_kuangbao", 6);
			player.addTempSkill("jlsg_shenfen_ban");
			let targets = event.targets.slice();
			while (targets.length) {
				const target = targets.shift();
				if (target?.isIn()) {
					await target.damage();
				}
			}
			targets = event.targets.slice();
			while (targets.length) {
				const target = targets.shift();
				if (target?.isIn() && target.hasDiscardableCards(target, "he")) {
					await target.discard({ cards: target.getDiscardableCards(target, "he") });
				}
			}
			await player.turnOver();
		},
		subSkill: {
			ban: {
				charlotte: true,
			},
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 3;
			},
			result: {
				player(player) {
					const targets = game.filterPlayer(current => current !== player && lib.jlsg.ai.aiOffenseScore(player, current) > 0);
					if (!targets.length) {
						return -2;
					}
					let score = targets.reduce((sum, target) => sum + lib.jlsg.ai.aiOffenseScore(player, target), 0) / 2;
					if (lib.jlsg.ai.aiNeedDefend(player)) {
						score -= 2;
					}
					return score - 1;
				},
			},
		},
	},
	jlsg_wushen: {
		mod: {
			cardname(card, player, name) {
				if (["sha", "tao"].includes(card.name)) {
					return "juedou";
				}
			},
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "useCard",
		},
		filter(event, player) {
			return event.card.name == "juedou" && event.cards && event.cards.length == 1 && ["sha", "tao"].includes(event.cards[0].name);
		},
		forced: true,
		async content(event, trigger, player) {},
		group: ["jlsg_wushen_cm"],
		subSkill: {
			cm: {
				audio: "jlsg_wushen",
				trigger: {
					source: "damageBegin1",
				},
				filter(event) {
					return event.player.group === "shen";
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.num++;
				},
			},
		},
		ai: {
			order: 4,
			useful: -1,
			value: -1,
			effect: {
				target(card, player, target, current) {
					if (get.tag(card, "respondSha") && current < 0) {
						return 1.5;
					}
					if (get.tag(card, "damage") && target.group === "shen") {
						return [1, 0, 1, -3];
					}
				},
			},
		},
	},
	jlsg_suohun: {
		onremove: true,
		marktext: "魂",
		intro: {
			content: "共有#个标记",
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "damageEnd",
			source: "damageSource",
		},
		filter(event, player, name) {
			if (name == "damageEnd") {
				return event.source && event.source != player;
			}
			return event.player != player && event.player?.isIn();
		},
		forced: true,
		async content(event, trigger, player) {
			let target = trigger.source,
				cnt = trigger.num;
			if (trigger.source == player) {
				target = trigger.player;
				cnt = 1;
			}
			target.addMark(event.name, cnt);
		},
		group: ["jlsg_suohun_die"],
		subSkill: {
			die: {
				audio: "jlsg_suohun",
				trigger: {
					player: "dyingBegin",
				},
				priority: 10,
				forced: true,
				skillAnimation: true,
				filter(event, player) {
					return player.hp <= 0;
				},
				async content(event, trigger, player) {
					let num = Math.ceil(player.maxHp / 2);
					await player.loseMaxHp(num);
					if (player.maxHp <= 0) {
						return;
					}
					await player.recoverTo(player.maxHp);
					player.update();
					const currents = game.filterPlayer(current => current.hasMark("jlsg_suohun"));
					for (const target of currents) {
						player.line(target, "fire");
						await game.delayx(1.5);
						let cnt = target.countMark("jlsg_suohun");
						if (cnt > 0) {
							target.clearMark("jlsg_suohun");
							await target.damage({ num: cnt });
						}
					}
				},
				ai: {
					threaten: 0.9,
					effect: {
						target(card, player, target) {
							if (target.maxHp == 1) {
								return;
							}
							let num = 0;
							for (let i = 0; i < game.players.length; i++) {
								const marks = game.players[i].countMark("jlsg_suohun");
								if (marks && get.attitude(target, game.players[i]) <= -2) {
									num += marks;
								}
							}
							if (get.tag(card, "damage")) {
								if (target.hp == 1) {
									return [0, 2 * num];
								}
								return [1, 0.5];
							}
						},
					},
				},
			},
		},
		ai: {
			maixie_defend: true,
		},
	},
	jlsg_juejing: {
		init2(player) {
			if (player.hp > 1) {
				player.hp = 1;
				player.update();
			}
		},
		mod: {
			maxHandcardBase: player => player.maxHp,
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "phaseBefore",
			player: ["changeHpAfter", "enterGame"],
		},
		filter: (event, player) => (event.name != "phase" || game.phaseNumber == 0) && player.hp > 1,
		forced: true,
		popup: false,
		async content(event, trigger, player) {
			if (player.hp > 1) {
				player.logSkill("jlsg_juejing");
				player.hp = 1;
				player.update();
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			skillTagFilter(player) {
				if (player.hasSkill("jlsg_longhun")) {
					return player.hasCard(card => {
						return get.suit(card, player) == "heart" || get.tag(card, "save");
					}, "hes");
				}
				return player.hasCard(card => get.tag(card, "save"), "hes");
			},
			effect: {
				target(card, player, target) {
					if (get.tag(card, "damage")) {
						if (target.getHp() > 1) {
							return;
						}
						if (get.tag(card, "damage") || get.tag(card, "loseHp")) {
							return [1, 2];
						}
					} else if (get.tag(card, "recover")) {
						if (target.getHp() > 0) {
							if (player.hasSkill("jlsg_longhun") && card.cards.length > 1) {
								return [1, 2];
							}
							return 0;
						}
					}
				},
			},
		},
		group: "jlsg_juejing_draw",
		subSkill: {
			draw: {
				audio: "jlsg_juejing",
				trigger: {
					player: ["dying", "dyingAfter"],
				},
				forced: true,
				async content(event, trigger, player) {
					await player.draw(2);
				},
			},
		},
	},
	jlsg_longhun: {
		audio: "ext:极略/audio/skill:4",
		logAudio(event, player) {
			return "ext:极略/audio/skill/jlsg_longhun" + (4 - lib.suit.indexOf(get.suit(event.cards[0], player))) + ".mp3";
		},
		mod: {
			aiOrder(player, card, num) {
				if (num <= 0 || !player.isPhaseUsing(true) || player.needsToDiscard() < 2) {
					return num;
				}
				if (get.event().skill == "jlsg_longhun" && card.name == "tao") {
					return num + 3.6;
				}
				let suit = get.suit(card, player);
				if (suit === "heart") {
					return num - 3.6;
				}
			},
			aiValue(player, card, num) {
				if (num <= 0) {
					return num;
				}
				let suit = get.suit(card, player);
				if (suit === "heart") {
					return num + 3.6;
				} else if (suit === "club") {
					return num + 1;
				} else if (suit === "spade") {
					return num + 1.8;
				}
			},
			aiUseful(player, card, num) {
				if (num <= 0) {
					return num;
				}
				let suit = get.suit(card, player);
				if (suit === "heart") {
					return num + 3;
				} else if (suit === "club") {
					return num + 1;
				} else if (suit === "spade") {
					return num + 1;
				}
			},
		},
		locked: false,
		enable: ["chooseToUse", "chooseToRespond"],
		prompt: "将♦牌当做杀，♥牌当做桃，♣牌当做闪，♠牌当做无懈可击使用或打出",
		viewAs(cards, player) {
			if (cards.length) {
				const suit = get.suit(cards[0], player);
				let name = { diamond: "sha", club: "shan", heart: "tao", spade: "wuxie" }[suit];
				if (name) {
					return { name, nature: name == "sha" ? "fire" : undefined };
				}
			}
			return null;
		},
		filter(event, player) {
			const filter = event.filterCard;
			const map = { sha: "diamond", shan: "club", tao: "heart", wuxie: "spade" };
			for (let name of Object.keys(map)) {
				if (filter(get.autoViewAs({ name, nature: name == "sha" ? "fire" : undefined }, "unsure"), player, event)) {
					if (player.countCards("hes", { suit: map[name] })) {
						return true;
					}
				}
			}
			return false;
		},
		selectCard: [1, 2],
		position: "hes",
		complexCard: true,
		filterCard(card, player, event) {
			if (ui.selected.cards.length) {
				return get.suit(card, player) == get.suit(ui.selected.cards[0], player);
			}
			event = event || get.event();
			const filter = event._backup.filterCard,
				suit = get.suit(card, player);
			const name = { diamond: "sha", club: "shan", heart: "tao", spade: "wuxie" }[suit];
			if (name) {
				return filter(get.autoViewAs({ name, nature: name == "sha" ? "fire" : undefined }, "unsure"), player, event);
			}
			return false;
		},
		getValue(event) {
			const player = event.player;
			const list = {};
			for (let card of player.getCards("hes")) {
				const suit = get.suit(card, player);
				if (!list[suit]?.length) {
					list[suit] = [];
				}
				list[suit].add(card);
			}
			for (let i in list) {
				list[i].sort((a, b) => get.value(b) - get.value(a));
			}
			return list;
		},
		getCheck(event) {
			const player = event.player,
				map = { sha: "diamond", shan: "club", tao: "heart", wuxie: "spade" };
			event.valueList ??= get.info("jlsg_longhun").getValue(event);
			let suit = null,
				double = true,
				max = 0;
			for (let name in map) {
				let useCard = get.autoViewAs({ name, nature: name == "sha" ? "fire" : undefined }, "unsure");
				if (!event._backup.filterCard(useCard, player, event)) {
					continue;
				} else if (!event.valueList[map[name]]?.length) {
					continue;
				}
				let temp = name == "wuxie" ? 3 : get.order(useCard, player);
				if (temp <= max) {
					continue;
				}
				suit = map[name];
				max = temp;
			}
			if (suit) {
				if (event.name != "chooseToUse") {
					double = false;
				} else if (suit == "club") {
					const evt = event.getParent();
					if (evt?.player && evt?.player?.isIn()) {
						double = get.effect(evt.player, { name: "guohe_copy2" }, evt.player, player) > 0;
					}
				} else if (suit == "heart") {
					if (event.type == "dying" && event.dying.hp < 0) {
						double = false;
					}
					if (player.countCards("hse", i => get.tag(i, "save") || get.suit(i, player) == "heart") < 3) {
						double = false;
					} else {
						double = player.isPhaseUsing(true) ? player.needsToDiscard() > 0 : player.hp > -1;
					}
				} else if (suit == "spade") {
					if (event.getParent(4).name == "phaseJudge") {
						double = false;
					}
				} else if (suit == "diamond") {
					const card = get.autoViewAs({ name: "sha", nature: "fire" }, "unsure");
					const filterTarget = event._backup.filterTarget,
						range = get.select(event._backup.selectTarget);
					game.checkMod(card, player, range, "selectTarget", player);
					const targets = game.filterPlayer(current => {
						if (typeof filterTarget == "function") {
							return filterTarget(card, player, current);
						} else if (typeof filterTarget == "boolean") {
							return filterTarget;
						}
						return false;
					});
					if (range[1] < 0 || range[0] == targets.length) {
						double = targets.reduce((eff, target) => eff + get.effect(target, card, player, player), 0) > 0;
					} else {
						double = targets.some(target => get.effect(target, card, player, player) > 0);
					}
				}
			}
			return [suit, double];
		},
		check(card) {
			const event = get.event(),
				player = get.player(),
				cards = ui.selected.cards?.slice();
			event.getCheck ??= get.info("jlsg_longhun").getCheck(event);
			const [suit, double] = event.getCheck;
			if (!suit) {
				return 0;
			} else if (cards?.length) {
				if (!double) {
					return 0;
				} else if (suit == "heart") {
					if (event.getTrigger()?.player && event.getTrigger()?.player != player) {
						if (get.attitude(player, event.getTrigger().player) < 0) {
							return 0;
						} else if (
							(function () {
								return get.value({ name: "tao" }, player) > get.value(cards.concat([card]), player);
							})()
						) {
							return 0;
						}
					}
				} else if (suit == "spade") {
					if (event.getTrigger()?.card?.cards?.length) {
						const gainCardsValue = get.value(event.getTrigger().card.cards, player),
							useCardValue = get.value(cards.concat([card]), player);
						if (gainCardsValue < useCardValue) {
							return 0;
						}
					}
				}
			}
			return event.valueList[suit].indexOf(card) + 1;
		},
		hiddenCard(player, name) {
			if (_status.connectMode && name == "wuxie" && player.countCards("hes") > 0) {
				return true;
			}
			let suit = { sha: "diamond", shan: "club", tao: "heart", wuxie: "spade" };
			return name && name in suit && player.countCards("hes", { suit: suit[name] }) > 0;
		},
		ai: {
			save: true,
			respondSha: true,
			respondShan: true,
			skillTagFilter(player, tag) {
				let name;
				switch (tag) {
					case "respondSha":
						name = "diamond";
						break;
					case "respondShan":
						name = "club";
						break;
					case "save":
						name = "heart";
						break;
				}
				if (!player.countCards("hes", { suit: name })) {
					return false;
				}
			},
			order(item, player) {
				const event = get.event();
				if (player && event.name == "chooseToUse") {
					let max = 0;
					const map = { sha: "diamond", shan: "club", tao: "heart" };
					for (let name in map) {
						let card = get.autoViewAs({ name: name, nature: name == "sha" ? "fire" : undefined }, "unsure");
						if (!event.filterCard(card, player, event)) {
							continue;
						} else if (!player.countCards("hes", i => get.suit(i, player) == map[name])) {
							continue;
						}
						let temp = name == "wuxie" ? 3 : get.order(card, player);
						if (temp > max) {
							max = temp;
						}
					}
					if (max > 0) {
						return max * 1.2;
					}
				}
				return 1;
			},
		},
		group: ["jlsg_longhun_effect"],
		subSkill: {
			effect: {
				trigger: {
					player: "useCard",
				},
				forced: true,
				popup: false,
				filter(event) {
					return event.skill == "jlsg_longhun" && event.cards && event.cards.length == 2;
				},
				async content(event, trigger, player) {
					switch (trigger.card.name) {
						case "tao":
							await game.doAsyncInOrder(trigger.targets, async target => await target.gainMaxHp());
							break;
						case "sha":
							trigger.effectCount += 2;
							break;
						case "shan":
							if (trigger.respondTo && trigger.respondTo[0]?.isIn()) {
								await trigger.respondTo[0].randomDiscard(2, "he");
							}
							break;
						case "wuxie":
							trigger.card.storage ??= {};
							trigger.card.storage.nowuxie = true;
							trigger.directHit.addArray(game.players);
							player
								.when({ global: "eventNeutralized" })
								.filter(evt => {
									if (evt.type != "card" && evt.name != "_wuxie") {
										return false;
									}
									return evt._neutralize_event.card == trigger.card;
								})
								.then(async (event, trigger, player) => {
									let cards = trigger.cards.filterInD("od");
									if (cards.length) {
										await player.gain(cards, "gain2");
									}
								});
							break;
					}
				},
			},
		},
	},
	jlsg_nizhan: {
		audio: "ext:极略/audio/skill:1",
		marktext: "逆",
		intro: {
			content: "mark",
		},
		trigger: {
			global: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			return event.player.isDamaged() || event.player.countMark("jlsg_nizhan");
		},
		forced: true,
		async content(event, trigger, player) {
			const { syncMark } = get.info("jlsg_weizhen");
			if (trigger.player.isDamaged()) {
				trigger.player.addMark(event.name);
			} else {
				trigger.player.removeMark(event.name);
			}
			syncMark(trigger.player);
		},
	},
	jlsg_cuifeng: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return game.hasPlayer(current => current.hasMark("jlsg_nizhan"));
		},
		selectTarget: 2,
		filterTarget(card, player, target) {
			if (ui.selected.targets.length) {
				return true;
			}
			return target.countMark("jlsg_nizhan");
		},
		complexTarget: true,
		targetprompt: ["失去标记", "获得标记"],
		multitarget: true,
		async content(event, trigger, player) {
			const [loser, gainer] = event.targets,
				{ syncMark } = get.info("jlsg_weizhen");
			loser.removeMark("jlsg_nizhan");
			syncMark(loser);
			gainer.addMark("jlsg_nizhan");
			syncMark(gainer);
			if (loser.canUse("sha", gainer, false, false)) {
				await loser.useCard({ name: "sha", isCard: true }, gainer, "noai", false);
			}
		},
		ai: {
			expose: 0.3,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 4;
			},
			result: {
				target(player, target) {
					const loser = ui.selected.targets[0];
					if (!loser) {
						return 1 + target.countMark("jlsg_nizhan") * 0.5;
					}
					const hurt = get.damageEffect(target, loser, target);
					return hurt - (target.hp <= 1 ? 2 : 0) + (get.attitude(player, loser) < 0 ? 3 : 0);
				},
			},
		},
	},
	jlsg_weizhen: {
		audio: "ext:极略/audio/skill:1",
		onremove(player, skill) {
			if (game.hasPlayer(current => current != player && current.hasSkill(skill, null, false, false))) {
				return;
			}
			for (let current of game.players) {
				current.removeSkill("jlsg_weizhen_debuff");
			}
		},
		trigger: {
			source: "damageBegin1",
			global: "phaseDrawBegin2",
		},
		filter(event, player) {
			if (event.name == "damage") {
				return event.player.countMark("jlsg_nizhan") >= 3;
			}
			if (event.numFixed) {
				return false;
			}
			if (event.player == player) {
				return game.hasPlayer(current => current.hasMark("jlsg_nizhan"));
			}
			return event.player.countMark("jlsg_nizhan") >= 2;
		},
		forced: true,
		async content(event, trigger, player) {
			if (trigger.name == "damage") {
				trigger.num++;
				return;
			}
			if (player == trigger.player) {
				// 描述为“摸牌数+1”的固定值，而非按持有「逆」的角色人数增加
				trigger.num += 1;
			}
			if (trigger.player.countMark("jlsg_nizhan") >= 2) {
				trigger.num--;
			}
		},
		syncMark(player) {
			if (!game.hasPlayer(current => current.hasSkill("jlsg_weizhen", null, false, false))) {
				return;
			}
			if (player.countMark("jlsg_nizhan") >= 4) {
				player.addSkill("jlsg_weizhen_debuff");
			} else {
				player.removeSkill("jlsg_weizhen_debuff");
			}
		},
		subSkill: {
			debuff: {
				audio: "jlsg_weizhen",
				charlotte: true,
				init(player, skill) {
					player.addSkillBlocker(skill);
				},
				onremove(player, skill) {
					player.removeSkillBlocker(skill);
				},
				skillBlocker(skill, player) {
					if (player.countMark("jlsg_nizhan") < 4) {
						return false;
					}
					const info = get.info(skill);
					return !info?.charlotte && !info?.persevereSkill && !get.is.locked(skill, player);
				},
			},
		},
	},
	jlsg_zhiming: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		onChooseToUse(event) {
			if (game.online || event.previous_jlsg_zhiming) {
				return;
			}
			const phaseUse = event.getParent(evt => evt.name == "phaseUse" && evt.player == event.player);
			const lastPhaseUse = game
				.getAllGlobalHistory("everything", evt => {
					if (evt.name != "phaseUse" || evt.player != event.player) {
						return false;
					}
					return evt != phaseUse;
				})
				.at(-1);
			const previous_jlsg_zhiming = lastPhaseUse?.jlsg_zhiming?.slice() || [false, false, false];
			event.set("previous_jlsg_zhiming", previous_jlsg_zhiming);
		},
		filter(event, player) {
			if (player.getHp() <= 0) {
				return false;
			}
			return event.previous_jlsg_zhiming?.some(i => i === false);
		},
		filterTarget: lib.filter.notMe,
		selectTarget() {
			return [1, get.player().getHp()];
		},
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			const targets = event.targets.sortBySeat();
			let info = event.getParent(2).previous_jlsg_zhiming || [false, false, false];
			if (info[0]) {
				info[0] = false;
			} else {
				const result = await player
					.chooseBool(`###是否失去1点体力？###令${get.translation(targets)}失去1点体力`, true)
					.set("ai", function () {
						const self = get.player(),
							list = get.event().targets;
						const gain = list.reduce((sum, target) => sum + lib.jlsg.ai.aiDamageScore(self, target, 1), 0);
						const cost = -lib.jlsg.ai.aiDamageScore(self, self, 1) + (self.hp <= 2 ? 2 : 0);
						return gain > cost;
					})
					.set("targets", targets)
					.forResult();
				if (result.bool) {
					info[0] = true;
					await player.loseHp(1);
					for (let target of targets) {
						if (target.isIn()) {
							await target.loseHp(1);
						}
					}
				}
			}
			if (!player.isIn()) {
				return;
			}
			if (info[1]) {
				info[1] = false;
			} else {
				const result = await player
					.chooseBool(`###是否翻面？###令${get.translation(targets)}翻面`, true)
					.set("ai", function () {
						const self = get.player(),
							list = get.event().targets;
						let score = 0;
						for (const target of list) {
							const att = lib.jlsg.ai.aiAttitude(self, target);
							score += -att * (target.isTurnedOver() ? -1 : 1) + (target.hp <= 2 ? 0.5 : 0);
						}
						return score > lib.jlsg.ai.aiAttitude(self, self) * (self.isTurnedOver() ? -0.8 : 0.8);
					})
					.set("targets", targets)
					.forResult();
				if (result.bool) {
					info[1] = true;
					await player.turnOver();
					for (let target of targets) {
						if (target.isIn()) {
							await target.turnOver();
						}
					}
				}
			}
			if (!player.isIn()) {
				return;
			}
			if (info[2]) {
				info[2] = false;
			} else {
				let targetMax = Math.max(...targets.map(p => p.countDiscardableCards(p, "he")));
				let cards = [];
				if (targetMax + 3 >= player.countDiscardableCards(player, "h")) {
					cards = player.getDiscardableCards(player, "h");
				} else {
					cards = player
						.getDiscardableCards(player, "h")
						.slice()
						.sort((a, b) => lib.jlsg.ai.aiSpendCardScore(b, player) - lib.jlsg.ai.aiSpendCardScore(a, player));
					if (cards.length > targetMax) {
						cards = cards.slice(0, targetMax);
					}
				}
				const result = await player
					.chooseToDiscard([1, Infinity], "he")
					.set("prompt2", `令${get.translation(targets)}弃置等量的牌`)
					.set("ai", c => get.event().cardsx?.includes(c))
					.set("cardsx", cards)
					.forResult();
				if (result?.bool && result.cards?.length) {
					info[2] = true;
					const num = result.cards.length;
					for (let target of targets) {
						if (target.isIn()) {
							let cards = target.getDiscardableCards(target, "he");
							if (cards.length) {
								await target.chooseToDiscard(num, "he", true);
							}
						}
					}
				}
			}
			const phaseUse = event.getParent(evtx => evtx.name == "phaseUse" && evtx.player == player);
			phaseUse.jlsg_zhiming = info;
		},
		ai: {
			expose: 0.4,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 2;
			},
			result: {
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "disrupt") - 2;
				},
			},
		},
	},
	jlsg_suyin: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (player.countCards("h")) {
				return false;
			}
			const evt = event.getl(player);
			return evt && evt.player == player && evt.hs && evt.hs.length > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###${get.prompt(event.skill)}###令一名角色翻面`)
				.set("ai", target => {
					if (target.hasSkillTag("noTurnover")) {
						return 0;
					}
					const player = get.player();
					return target.isTurnedOver() ? lib.jlsg.ai.aiTargetScore(player, target, "support") + 2 : lib.jlsg.ai.aiTargetScore(player, target, "disrupt");
				})
				.forResult();
		},
		async content(event, trigger, player) {
			let target = event.targets[0];
			await target.turnOver();
			if (!target.isTurnedOver() && target.isDamaged()) {
				await target.recoverTo(target.maxHp);
			}
		},
		ai: {
			expose: 0.3,
		},
	},
	jlsg_dianjie: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["phaseDrawBegin1", "phaseUseBefore"],
		},
		prompt(event, player) {
			if (event.name != "phaseUse") {
				return "是否发动【电界】跳过摸牌阶段？";
			}
			return "是否发动【电界】跳过出牌阶段？";
		},
		check(event, player) {
			const scene = lib.jlsg.ai.aiScene(player);
			if (event.name != "phaseUse") {
				// 跳过摸牌以换取判定：手牌枯竭或濒危时不可冒险
				if (player.countCards("h") <= 2 || player.hp <= 2 || scene === "defend") {
					return -1;
				}
			} else {
				// 跳过出牌：手牌有高价值牌、需要出牌压制或手中的牌不多时均不跳过
				if (
					player.countCards("h", function (card) {
						return get.value(card, player) > 7;
					})
				) {
					return -1;
				}
				if (player.countCards("h") - player.hp >= 3 || scene === "attack" || player.countCards("h") < 3) {
					return -1;
				}
			}
			return 1;
		},
		async content(event, trigger, player) {
			trigger.finish();
			trigger.untrigger();
			const result1 = await player
				.judge({
					judge(card) {
						const suit = get.suit(card);
						if (suit == "spade") {
							return 4;
						} else if (suit == "club") {
							return 2;
						}
						return 0;
					},
					judge2(result) {
						return !!result.bool;
					},
				})
				.forResult();
			let result2;
			if (result1?.suit == "spade") {
				result2 = await player
					.chooseTarget({
						prompt: "选择一个目标对其造成2点雷电伤害",
						ai(target) {
							return lib.jlsg.ai.aiOffenseScore(get.player(), target, 2, "thunder");
						},
					})
					.forResult();
			} else if (result1?.suit == "club") {
				result2 = await player
					.chooseTarget({
						prompt: "选择任意个目标将其横置",
						selectTarget: [1, game.countPlayer()],
						filterTarget(card, player, target) {
							return !target.isLinked();
						},
						ai(target) {
							return lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt");
						},
					})
					.forResult();
			}
			if (result2?.bool && result2.targets?.length) {
				player.line(result2.targets, "thunder");
				if (result1?.suit == "spade") {
					await result2.targets[0].damage("thunder", 2);
				} else if (result1?.suit == "club") {
					await game.doAsyncInOrder(result2.targets, async target => await target.link());
				}
			}
		},
	},
	jlsg_shendao: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "judge",
		},
		async cost(event, trigger, player) {
			const processAI = (function () {
				const judgingResult = trigger.judge(trigger.player.judging[0]),
					att1 = get.attitude(player, trigger.player);
				const list = game.filterPlayer().reduce((list, current) => {
					const att2 = get.attitude(player, current);
					let cards = current.getCards("ej");
					if (current == player) {
						cards = player.getCards("hejs", card => {
							if (!["h", "s"].includes(get.position(card))) {
								return true;
							}
							const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
							if (mod2 != "unchanged") {
								return mod2;
							}
							const mod = game.checkMod(card, player, "unchanged", "cardRespondable", player);
							if (mod != "unchanged") {
								return mod;
							}
							return true;
						});
					}
					cards = cards.reduce((list2, card) => {
						let info = [card, current],
							position = get.position(card),
							val = get.value(card, current) * Math.sign(att2),
							result = trigger.judge(card) - judgingResult;
						if (get.subtype(card) == "equip2") {
							val /= 2;
						} else {
							val /= 6;
						}
						if (att1 == 0 || result == 0) {
							if (current.hasSkillTag("noe") && position == "e") {
								if (att2 > 0) {
									info.push(0.5);
								} else {
									info.push(-0.5);
								}
							} else if (position == "j") {
								if (att2 > 0) {
									info.add(1);
								} else {
									info.push(-1);
								}
							}
						} else if (att1 > 0) {
							info.push(result - val);
						} else {
							info.push(-result - val);
						}
						list2.push(info);
						return list2;
					}, []);
					return list.concat(cards);
				}, []);
				const max = list.reduce((max, info) => {
					const [card1, target1, num1 = 0] = max,
						[card2, target2, num2 = 0] = info;
					return num1 > num2 ? max : info;
				}, []);
				return max;
			})();
			event.result = await player
				.chooseCardTarget({
					prompt: get.prompt(event.skill),
					prompt2: "选择一打出张手牌，或选择一名角色场上的一张牌，替换之。",
					selectCard: [0, 1],
					position: "hs",
					filterCard(card, player) {
						const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
						if (mod2 != "unchanged") {
							return mod2;
						}
						const mod = game.checkMod(card, player, "unchanged", "cardRespondable", player);
						if (mod != "unchanged") {
							return mod;
						}
						return true;
					},
					ai1(card) {
						const [cardx, targetx] = get.event().processAI;
						if (targetx != player) {
							return 0;
						}
						return card == cardx;
					},
					selectTarget: [0, 1],
					filterTarget: (_, player, target) => target.countCards("ej"),
					ai2(target) {
						const [cardx, targetx] = get.event().processAI;
						return target == targetx;
					},
					complexSelect: true,
					filterOk() {
						if (!ui.selected.cards?.length && !ui.selected.targets?.length) {
							return false;
						}
						return !(ui.selected.cards?.length * ui.selected.targets?.length);
					},
					processAI: () => processAI,
				})
				.forResult();
			if (event.result?.bool) {
				event.result.cost_data = processAI;
			}
		},
		async content(event, trigger, player) {
			const [cardx] = event.cost_data;
			if (event.targets?.length) {
				const result = await player
					.choosePlayerCard(event.targets[0], "请选择改判牌", "ej", true)
					.set("ai", ({ link: card }) => {
						const event = get.event();
						const trigger = event.getTrigger(),
							{ cardx, player, judging } = event;
						if (cardx == card) {
							return 114514;
						}
						let result = trigger.judge(card) - trigger.judge(judging);
						let attitude = get.attitude(player, trigger.player);
						if (attitude == 0 || result == 0) {
							return 0;
						}
						if (attitude > 0) {
							return result - get.value(card) / 2;
						}
						return -result - get.value(card) / 2;
					})
					.set("judging", trigger.player.judging[0])
					.set("cardx", cardx)
					.forResult();
				if (!result?.bool || !result.links?.length) {
					return;
				}
				event.cards = result.links;
			}
			const next = player.respond(event.cards, "highlight", "noOrdering");
			await next;
			const { cards } = next;
			if (cards?.length) {
				player.$gain2(trigger.player.judging[0]);
				await player.gain(trigger.player.judging[0]);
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
	jlsg_leihun: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "damageBegin4",
		},
		forced: true,
		filter(event) {
			return event.nature == "thunder";
		},
		async content(event, trigger, player) {
			trigger.cancel();
			await player.recover(trigger.num);
		},
		ai: {
			nothunder: true,
			effect: {
				target(card, player, target, current) {
					if (get.tag(card, "thunderDamage")) {
						if (target.isHealthy()) {
							return "zerotarget";
						}
						if (target.hp == 1) {
							return [0, 2];
						}
						return [0, 1];
					}
				},
			},
		},
	},
	jlsg_shelie: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "useCard",
		},
		filter(event, player) {
			return !player.hasHistory("useSkill", evt => {
				return evt.skill == "jlsg_shelie" && evt.event.type0 == get.type2(event.card);
			});
		},
		forced: true,
		popup: false,
		async content(event, trigger, player) {
			const type0 = get.type2(trigger.card);
			event.type0 = type0;
			const cards = [get.cardPile2(c => get.type2(c) != type0, "random")];
			if (!cards[0]) {
				return;
			}
			player.logSkill(event.name);
			let card2 = get.cardPile2(c => get.type2(c) != type0 && !cards.includes(c), "random");
			if (card2) {
				cards.push(card2);
			}
			await player.gain({ cards, animate: "draw2", log: true });
		},
	},
	jlsg_gongxin: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			return target != player && target.countCards("h");
		},
		async content(event, trigger, player) {
			const target = event.target;
			game.log(player, "观看了", target, "的手牌");
			const result1 = await player.gainPlayerCard(target, "h", "visible", "visibleMove").forResult();
			if (!result1.bool) {
				return;
			}
			if (!target.hasDiscardableCards(player, "h")) {
				return;
			}
			const card = result1.cards[0];
			let prompt = `###是否弃置${get.translation(target)}一张牌？###令${get.translation(target)}不能使用或打出其余花色的牌`;
			const result2 = await player
				.discardPlayerCard(prompt, target, "h", "visible")
				.set("target", target)
				.set("suit", get.suit(card, target))
				.set("filterButton", button => get.suit(button.link, get.event().target) != get.event().suit)
				.set("ai", button => get.value(button.link, get.event().target))
				.forResult();
			if (!result2.bool) {
				return;
			}
			const suits = [get.suit(card, target), get.suit(result2.cards[0], target)];
			target.setStorage(
				"jlsg_gongxin_debuff",
				lib.suit.filter(s => !suits.includes(s)),
				true
			);
			target.addTempSkill("jlsg_gongxin_debuff");
		},
		subSkill: {
			debuff: {
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: "攻",
				intro: {
					name: "攻心",
					content: "本回合不能使用或打出$",
				},
				mod: {
					cardEnabled(card, player) {
						if (player.hasStorage("jlsg_gongxin_debuff", get.suit(card))) {
							return false;
						}
					},
					cardRespondable(card, player) {
						if (player.hasStorage("jlsg_gongxin_debuff", get.suit(card))) {
							return false;
						}
					},
					cardSavable(card, player) {
						if (player.hasStorage("jlsg_gongxin_debuff", get.suit(card))) {
							return false;
						}
					},
				},
			},
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 4;
			},
			result: {
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "disrupt") * 1.5 - target.countCards("h") * 0.3;
				},
			},
		},
	},
	jlsg_tianqi: {
		audio: "ext:极略/audio/skill:2",
		enable: ["chooseToUse", "chooseToRespond"],
		hiddenCard(player, name) {
			if (!lib.inpile.includes(name)) {
				return false;
			}
			if (player.isDying()) {
				return false;
			}
			let type = get.type(name);
			if (!["basic", "trick"].includes(type)) {
				return false;
			}
			if (player.isPhaseUsing(true) && get.event().type == "phase") {
				let basic = player.hasStorage("jlsg_tianqi_used", "basic"),
					trick = player.hasStorage("jlsg_tianqi_used", "trick");
				return (type == "basic" && !basic) || (type == "trick" && !trick);
			}
			return true;
		},
		filter(event, player) {
			if (player.isDying()) {
				return false;
			}
			let basic = player.hasStorage("jlsg_tianqi_used", "basic"),
				trick = player.hasStorage("jlsg_tianqi_used", "trick");
			if (player.isPhaseUsing(true) && event.type == "phase" && basic && trick) {
				return false;
			}
			for (let i of lib.inpile) {
				let type = get.type(i);
				if (!["basic", "trick"].includes(type)) {
					continue;
				}
				if (event.type == "phase") {
					if (type == "basic" && basic) {
						continue;
					} else if (type == "trick" && trick) {
						continue;
					}
				}
				if (i == "sha") {
					for (let j of lib.inpile_nature) {
						if (event.filterCard(get.autoViewAs({ name: i, nature: j }, "unsure"), player, event)) {
							return true;
						}
					}
				} else if ((type == "basic" || type == "trick") && event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event)) {
					return true;
				}
			}
			return false;
		},
		direct: true,
		chooseButton: {
			dialog(event, player) {
				let list1 = [],
					list2 = [],
					basic = player.hasStorage("jlsg_tianqi_used", "basic"),
					trick = player.hasStorage("jlsg_tianqi_used", "trick");
				for (let i of lib.inpile) {
					let type = get.type(i);
					if (!["basic", "trick"].includes(type)) {
						continue;
					}
					if (player.isPhaseUsing(true) && event.type == "phase") {
						if (type == "basic" && basic) {
							continue;
						} else if (type == "trick" && trick) {
							continue;
						}
					}
					if (type == "basic") {
						if (i == "sha") {
							let natures = lib.inpile_nature.concat([null]);
							for (let j of natures) {
								if (event.filterCard(get.autoViewAs({ name: i, nature: j }, "unsure"), player, event)) {
									list1.push([type, "", i, j]);
								}
							}
						} else if (event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event)) {
							list1.push([type, "", i]);
						}
					}
					if (type == "trick") {
						if (event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event)) {
							list2.push([type, "", i]);
						}
					}
				}
				let dialog = ui.create.dialog();
				if (list1.length) {
					dialog.add("基本牌");
					dialog.add([list1, "vcard"]);
				}
				if (list2.length) {
					dialog.add("锦囊牌");
					dialog.add([list2, "vcard"]);
				}
				return dialog;
			},
			filter(button, player) {
				let evt = get.event().getParent();
				return evt.filterCard(get.autoViewAs({ name: button.link[2], nature: button.link[3] }, "unsure"), player, evt);
			},
			check(button) {
				const player = get.player(),
					event = get.event().getParent(),
					card = get.autoViewAs({ name: button.link[2], nature: button.link[3] }, "unsure"),
					knowHead = _status.pileTop?.isKnownBy(player);
				let val = event.type == "phase" ? player.getUseValue(card) / 10 : 3;
				if (val > 0 && event.type !== "phase" && get.tag(event.getParent(), "damage") && event.getParent().name != "juedou" && !player.countCards("h", { name: button.link[2] }) && (!knowHead || get.type(ui.cardPile.firstChild, "trick") == get.type(button.link[2], "trick") || event.getParent().baseDamage > 1)) {
					return val;
				}
				let loseHpEffect = get.effect(player, { name: "losehp" }, player, player);
				if (!knowHead) {
					loseHpEffect /= 2;
				} else {
					if (get.type(_status.pileTop, "trick") == get.type(button.link[2], "trick")) {
						loseHpEffect = 0;
					}
				}
				// 濒危时不以体力赌未知牌堆顶，进攻态势下适度放大收益
				if (lib.jlsg.ai.aiNeedDefend(player)) {
					loseHpEffect *= 2;
				} else if (lib.jlsg.ai.aiScene(player) === "attack") {
					val *= 1.15;
				}
				return val + loseHpEffect;
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_tianqi_backup"));
				backup.links = links[0];
				backup.viewAs = {
					name: links[0][2],
					nature: links[0][3],
				};
				return backup;
			},
			prompt(links, player) {
				return "亮出牌堆顶的一张牌，并将此牌当" + get.translation(links[0][2]) + "使用或打出.若亮出的牌不为" + get.translation(links[0][0]) + "牌，你须先失去1点体力。(你的出牌阶段每个类别限一次)";
			},
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 4;
			},
			threaten: 4,
			fireAttack: true,
			respondShan: true,
			respondSha: true,
			skillTagFilter(player, tag, arg) {
				if (player.isDying()) {
					return false;
				}
				let basic = player.hasStorage("jlsg_tianqi_used", "basic"),
					trick = player.hasStorage("jlsg_tianqi_used", "trick");
				if (player.isPhaseUsing(true)) {
					return !basic || !trick;
				}
			},
			result: {
				player(player) {
					if (get.event().dying) {
						return get.attitude(player, get.event().dying);
					}
					let knowHead = _status.pileTop?.isKnownBy(player);
					if (knowHead) {
						return 1;
					}
					if (!knowHead) {
						// 未知牌堆顶时按自身血线与手牌储备决定是否优先发动，避免纯随机波动
						return (lib.jlsg.ai.aiNeedDefend(player) ? 0.3 : 0.7) + (player.countCards("h") > 3 ? 0.2 : 0);
					}
				},
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_tianqi",
				filterCard: () => false,
				selectCard: -1,
				popname: true,
				log: false,
				async precontent(event, trigger, player) {
					player.logSkill("jlsg_tianqi");
					const type = get.type2(get.info("jlsg_tianqi_backup").links[2]);
					game.log(player, "声明了" + get.translation(type) + "牌");
					if (player.isPhaseUsing(true) && event.getParent().type == "phase") {
						player.addTempSkill("jlsg_tianqi_used", "phaseUseAfter");
						player.markAuto("jlsg_tianqi_used", type);
					}
					const cards = get.cards(1);
					await player.showCards(cards);
					event.result.card = get.autoViewAs({ ...event.result.card, cards: undefined }, cards);
					event.result.cards = cards;
					if (get.type(cards[0], "trick") != type) {
						await player.loseHp();
					}
				},
			},
			used: {
				charlotte: true,
				temp: true,
				init(player, skill) {
					player.setStorage(skill, [], true);
				},
				onremove: true,
			},
		},
	},
	jlsg_tianji: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "phaseUseBegin",
		},
		frequent: true,
		filter(event, player) {
			if (ui.cardPile.hasChildNodes() === false && !_status.pileTop) {
				return false;
			}
			return true;
		},
		async content(event, trigger, player) {
			const cards = get.cards(3);
			if (!cards.length) {
				return;
			}
			await game.cardsGotoOrdering(cards);
			const result = await player
				.chooseToMove_new()
				.set("list", [["牌堆顶", cards], ["获得的牌"]])
				.set("prompt", "天机：请选择获得至多一张牌，并可以改变其余牌的顺序")
				.set("filterMove", function (from, to, moved) {
					if (to == 1) {
						return moved[1].length < 1;
					}
					return true;
				})
				.set("processAI", function (list) {
					let top = list[0][1],
						player = get.player(),
						target = get.event().getParent("phase")?.player || player,
						att = lib.jlsg.ai.aiAttitude(player, target),
						gain = [];
					top.sort((a, b) => {
						if (att > 1) {
							return get.value(b, target) - get.value(a, target);
						}
						return get.value(a, target) - get.value(b, target);
					});
					if (att > 1) {
						// 队友回合：把高价值牌留在牌堆顶，仅取自己更急需的牌
						if (player.getUseValue(top[0]) >= target.getUseValue(top[0]) + 1 && lib.jlsg.ai.aiSpendCardScore(top[0], player) > 5) {
							gain.push(top.shift());
						}
					} else if (lib.jlsg.ai.aiSpendCardScore(top[top.length - 1], player) > 5 || get.value(top[top.length - 1], target) > 6) {
						// 对手回合：取走己方有用牌或会增强对手的高价值牌
						gain.push(top.pop());
					}
					return [top, gain];
				})
				.forResult();
			let top = cards,
				gain;
			if (result.bool) {
				top = result.moved[0];
				gain = result.moved[1];
			}
			top.reverse();
			for (let i = 0; i < top.length; i++) {
				ui.cardPile.insertBefore(top[i], ui.cardPile.firstChild);
			}
			game.addCardKnower(top, player);
			if (gain?.length) {
				await player.gain(gain, "draw");
			}
			game.updateRoundNumber();
			await game.delayx();
		},
	},
	jlsg_xianzhu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["recoverAfter", "loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		getIndex(event, player) {
			if (event.name === "recover") {
				return [event.player];
			}
			return game
				.filterPlayer(current => {
					const evt = event.getl(current);
					return evt?.es?.length;
				})
				.sortBySeat();
		},
		filter(event, player, name, target) {
			return target?.isIn();
		},
		direct: true,
		async content(event, trigger, player) {
			const target = event.indexedData;
			let num = 1;
			if (trigger.name !== "recover") {
				num = trigger.getl(target).es.length;
			}
			while (num-- > 0) {
				const result = await player
					.chooseBool({
						prompt: get.prompt(event.name, target),
						prompt2: "令其摸两张牌",
						ai(event, player) {
							return lib.jlsg.ai.aiAidScore(player, event.indexedData, "draw", 2) > 0;
						},
					})
					.forResult();
				if (result?.bool) {
					player.logSkill(event.name, [target]);
					await target.draw({ num: 2 });
				} else {
					break;
				}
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
	jlsg_liangyuan: {
		onremove: ["jlsg_liangyuan_insertPhase"],
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		skillAnimation: true,
		limited: true,
		animationColor: "fire",
		filterTarget(card, player, target) {
			return player != target && target.hasSex("male");
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			player.markSkillCharacter(event.name, event.target, get.translation(event.name), `你的自然回合结束时，${get.translation(event.target)}进行一个额外回合`);
			player.markAuto("jlsg_liangyuan_insertPhase", [event.target]);
			event.target.addSkill("jlsg_liangyuan_insertPhase");
		},
		subSkill: {
			insertPhase: {
				charlotte: true,
				trigger: {
					global: "phaseEnd",
				},
				filter(event, player) {
					return !event.skill && event.getParent().name == "phaseLoop" && event.player.hasStorage("jlsg_liangyuan_insertPhase", player);
				},
				forced: true,
				async content(event, trigger, player) {
					player.insertPhase(event.name);
				},
			},
		},
		ai: {
			threaten(player, target) {
				if (
					game.hasPlayer(function (current) {
						return current.hasSkill("jlsg_liangyuan_insertPhase");
					})
				) {
					return 3;
				}
			},
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support");
			},
			result: {
				target(player, target) {
					return lib.jlsg.ai.aiAttitude(player, target) * 3 + (target.hp <= 2 ? 1 : 0);
				},
			},
		},
	},
	jlsg_tianzi: {
		mod: {
			maxHandcard(player, num) {
				return num + game.countPlayer(cur => cur != player);
			},
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "phaseDrawBegin2",
		},
		filter(event, player) {
			return !event.numFixed && game.countPlayer(cur => cur != player);
		},
		forced: true,
		async content(event, trigger, player) {
			trigger.num += game.countPlayer(cur => cur != player);
		},
	},
	jlsg_meixin: {
		onremove: true,
		enable: "phaseUse",
		marktext: "魅",
		intro: {
			content: "正在遭受女性毒打",
		},
		audio: "ext:极略/audio/skill:4",
		filter(event, player) {
			const num =
				game.countPlayer(current => {
					return current.hasMark("jlsg_meixin");
				}) + 1;
			if (player.countDiscardableCards(player, "he") < num) {
				return false;
			}
			return game.hasPlayer(current => {
				if (current == player) {
					return false;
				}
				if (!current.hasSex("male")) {
					return false;
				}
				return !current.hasMark("jlsg_meixin");
			});
		},
		position: "he",
		selectCard() {
			const num =
				game.countPlayer(current => {
					return current.hasMark("jlsg_meixin");
				}) + 1;
			return [num, num];
		},
		filterCard: lib.filter.cardDiscardable,
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player()) > 2;
		},
		filterTarget(card, player, target) {
			if (target == player) {
				return false;
			}
			if (!target.hasSex("male")) {
				return false;
			}
			return !target.hasMark("jlsg_meixin");
		},
		filterOk() {
			const player = get.player(),
				target = ui.selected.targets[0];
			if (_status.connectMode && !player.isAuto) {
				return true;
			} else if (!_status.auto) {
				return true;
			}
			if (get.attitude(player, target) > 1) {
				return false;
			} else {
				return true;
			}
		},
		prompt() {
			const num =
				game.countPlayer(current => {
					return current.hasMark("jlsg_meixin");
				}) + 1;
			return `魅心：弃置${num}张牌并选择一名其他男性角色，令其直到其回合开始前遭受女性毒打`;
		},
		async content(event, trigger, player) {
			event.target.addMark("jlsg_meixin", 1);
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 6;
			},
			result: {
				player(player, target) {
					if (!target?.isIn() || lib.jlsg.ai.aiAttitude(player, target) >= 1) {
						return 0;
					}
					const num = game.countPlayer(current => current.hasMark("jlsg_meixin")) + 1;
					return lib.jlsg.ai.aiSpendCardScore(player.getCards("he").sort((a, b) => lib.jlsg.ai.aiSpendCardScore(b, player) - lib.jlsg.ai.aiSpendCardScore(a, player))[num - 1], player) > 2 ? 0.5 : 0;
				},
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "disrupt");
				},
			},
		},
		group: "jlsg_meixin_effect",
		subSkill: {
			effect: {
				trigger: {
					global: ["phaseBegin", "useCardAfter"],
				},
				filter(event, player, name) {
					if (name == "phaseBegin") {
						return event.player.hasMark("jlsg_meixin");
					} else {
						if (!event.player.hasSex("female") && event.player != player) {
							return false;
						}
						return game.hasPlayer(current => {
							return current.hasMark("jlsg_meixin");
						});
					}
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					if (event.triggername == "phaseBegin") {
						trigger.player.removeMark("jlsg_meixin", trigger.player.countMark("jlsg_meixin"), false);
					} else {
						const type = get.type2(trigger.card);
						let targets = game.filterPlayer(cur => cur.hasMark("jlsg_meixin")).sortBySeat(player);
						player.logSkill("jlsg_meixin", targets);
						for (const target of targets) {
							if (!target.isIn()) {
								continue;
							}
							if (type === "basic") {
								if (!target.hasDiscardableCards(target, "he")) {
									continue;
								}
								await target.discard(target.getDiscardableCards("he").randomGet());
							} else if (type === "trick") {
								if (!target.hasGainableCards(player, "he")) {
									continue;
								}
								let card = target.getGainableCards(player, "he").randomGet();
								await player.gain(card, target, "giveAuto", "bySelf");
							} else if (type === "equip") {
								await target.damage(player);
							}
							await game.delayx();
						}
					}
				},
			},
		},
	},
	jlsg_lihun: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseEnd",
		},
		filter: () => true,
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2("jlsg_lihun"), lib.filter.notMe)
				.set("ai", target => {
					return lib.jlsg.ai.aiTargetScore(get.player(), target, "control") + get.rank(target) * 0.5;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			player.setStorage("jlsg_lihun", target, true);
			target.insertPhase("jlsg_lihun");
		},
		group: ["jlsg_lihun_swapControl"],
		subSkill: {
			swapControl: {
				audio: false,
				trigger: {
					global: "phaseBeginStart",
				},
				filter(event, player) {
					if (player.storage?.jlsg_lihun != event.player) {
						return false;
					}
					return player != event.player && !event.player._trueMe;
				},
				charlotte: true,
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					player.removeStorage("jlsg_lihun");
					player.markAuto("jlsg_lihun");
					trigger.player._trueMe = player;
					game.addGlobalSkill("autoswap");
					if (trigger.player == game.me) {
						game.notMe = true;
						if (!_status.auto) {
							ui.click.auto();
						}
					}
					trigger.player.addTempSkill("jlsg_lihun_buff", { player: "phaseAfter" });
				},
			},
			buff: {
				sourceSkill: "jlsg_lihun",
				trigger: {
					player: ["phaseAfter"],
					global: ["phaseBeforeStart", "dieAfter"],
				},
				lastDo: true,
				charlotte: true,
				forceDie: true,
				forced: true,
				popup: false,
				filter(event, player) {
					if (event.name == "die") {
						if (event.player != player && event.player != player._trueMe) {
							return false;
						}
					}
					return true;
				},
				async content(event, trigger, player) {
					player.removeSkill(event.name);
				},
				onremove(player) {
					if (player == game.me) {
						if (!game.notMe) {
							game.swapPlayerAuto(player._trueMe);
						} else {
							delete game.notMe;
						}
						if (_status.auto) {
							ui.click.auto();
						}
					}
					delete player._trueMe;
				},
				mark: true,
				marktext: "离",
				intro: {
					name: "离魂",
					content: "使用牌无次数距离限制，且可以指定任意角色为目标，且可指定任意名目标",
				},
				mod: {
					cardUsable: () => Infinity,
					targetInRange: () => true,
					playerEnabled(card, player, target) {
						let info = get.info(card);
						if (!info || player.storage.jlsg_lihun_mod) {
							return;
						}
						if (info.modTarget) {
							if (typeof info.modTarget == "boolean") {
								return info.modTarget;
							} else if (typeof info.modTarget == "function") {
								player.setStorage("jlsg_lihun_mod", true);
								let bool = Boolean(info.modTarget(card, player, target));
								player.removeStorage("jlsg_lihun_mod");
								return bool;
							}
						}
						if (info.selectTarget) {
							return true;
						}
						return true;
					},
					selectTarget(card, player, num) {
						num = get.select(num);
						if (get.info(card).allowMultiple === false) {
							if (num[1] < 0) {
								if (num[0] === num[1]) {
									num[0] = 1;
								}
								num[1] = 1;
							}
						} else if (num[1] > 0) {
							num[1] = Infinity;
						} else if (num[0] <= -1 || num[1] <= -1) {
							num[0] = 1;
							num[1] = Infinity;
						} else if (get.info(card, player)?.filterTarget) {
							num[0] = 1;
							num[1] = Infinity;
						}
					},
				},
			},
		},
	},
	jlsg_jueshi: {
		init2(player, skill) {
			if (player.maxHp != 1) {
				player.useSkill(skill);
			}
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "showCharacterEnd",
		},
		filter(event, player) {
			return player.maxHp != 1;
		},
		priority: 114514,
		forced: true,
		delay: false,
		async content(event, trigger, player) {
			player.maxHp = 1;
			player.update();
		},
		group: ["jlsg_jueshi_dying", "jlsg_jueshi_guard"],
		subSkill: {
			dying: {
				audio: "jlsg_jueshi",
				trigger: {
					player: "dying",
				},
				locked: true,
				direct: true,
				async content(event, trigger, player) {
					while (player.isDying()) {
						const cards = Array.from(ui.cardPile.childNodes)
							.filter(c => player.canSaveCard(c, player))
							.concat(game.filterPlayer().flatMap(p => p.getCards("h", c => player.canSaveCard(c, player))))
							.filter(card => ["tao", "jiu", "jlsgqs_mei"].includes(get.name(card)) && player.canUse(card, player, false, false));
						player.logSkill(event.name);
						const card = cards.randomRemove();
						if (!card) {
							break;
						}
						await player.useCard(card, player);
					}
				},
			},
			guard: {
				audio: "jlsg_jueshi",
				charlotte: true,
				forced: true,
				trigger: {
					player: ["gainMaxHpBefore", "loseMaxHpBefore"],
				},
				filter(event, player) {
					return player.hasSkill("jlsg_jueshi");
				},
				async content(event, trigger, player) {
					trigger.cancel();
				},
			},
		},
	},
	jlsg_shayi: {
		onremove(player, skill) {
			player.removeGaintag(skill);
		},
		audio: "ext:极略/audio/skill:4",
		mod: {
			targetInRange(card) {
				if (card.name === "sha") {
					return true;
				}
			},
			cardUsable(card) {
				if (card.name === "sha") {
					return Infinity;
				}
			},
		},
		enable: "chooseToUse",
		filter(event, player) {
			return player.isPhaseUsing() && player.hasCard(card => card.hasGaintag("jlsg_shayi"));
		},
		filterCard(card, player) {
			return card.hasGaintag("jlsg_shayi");
		},
		position: "hs",
		log: false,
		viewAs: { name: "sha" },
		viewAsFilter(player) {
			if (
				!player.countCards("hs", card => {
					return card.hasGaintag("jlsg_shayi");
				})
			) {
				return false;
			}
		},
		prompt: "将一张“杀意”牌当【杀】使用",
		check: card => lib.jlsg.ai.aiSpendCardScore(card, get.player()) > 2.5,
		async precontent(event, trigger, player) {
			player.logSkill("jlsg_shayi");
			await player.draw({ num: 1 });
		},
		ai: {
			skillTagFilter(player) {
				if (
					!player.countCards("hes", card => {
						return card.hasGaintag("jlsg_shayi");
					})
				) {
					return false;
				}
			},
			respondSha: true,
			yingbian(card, player, targets, viewer) {
				if (get.attitude(viewer, player) <= 0) {
					return 0;
				}
				let base = 0,
					hit = false;
				if (get.cardtag(card, "yingbian_hit")) {
					hit = true;
					if (
						targets.some(target => {
							return (
								target.mayHaveShan(
									viewer,
									"use",
									target.getCards("h", i => {
										return i.hasGaintag("sha_notshan");
									})
								) &&
								get.attitude(viewer, target) < 0 &&
								get.damageEffect(target, player, viewer, get.natureList(card)) > 0
							);
						})
					) {
						base += 5;
					}
				}
				if (get.cardtag(card, "yingbian_add")) {
					if (
						game.hasPlayer(function (current) {
							return !targets.includes(current) && lib.filter.targetEnabled2(card, player, current) && get.effect(current, card, player, player) > 0;
						})
					) {
						base += 5;
					}
				}
				if (get.cardtag(card, "yingbian_damage")) {
					if (
						targets.some(target => {
							return (
								get.attitude(player, target) < 0 &&
								(hit ||
									!target.mayHaveShan(
										viewer,
										"use",
										target.getCards("h", i => {
											return i.hasGaintag("sha_notshan");
										})
									) ||
									player.hasSkillTag(
										"directHit_ai",
										true,
										{
											target: target,
											card: card,
										},
										true
									)) &&
								!target.hasSkillTag("filterDamage", null, {
									player: player,
									card: card,
									jiu: true,
								})
							);
						})
					) {
						base += 5;
					}
				}
				return base;
			},
			canLink(player, target, card) {
				if (!target.isLinked() && !player.hasSkill("wutiesuolian_skill")) {
					return false;
				}
				if (player.hasSkill("jueqing") || player.hasSkill("gangzhi") || target.hasSkill("gangzhi")) {
					return false;
				}
				return true;
			},
			basic: {
				useful: [5, 3, 1],
				value: [5, 3, 1],
			},
			order(item, player) {
				let res = 3.2;
				if (player.hasSkillTag("presha", true, null, true)) {
					res = 10;
				}
				if (typeof item !== "object" || !game.hasNature(item, "linked") || game.countPlayer(cur => cur.isLinked()) < 2) {
					return res;
				}
				let uv = player.getUseValue(item, true);
				if (uv <= 0) {
					return res;
				}
				let temp = player.getUseValue("sha", true) - uv;
				if (temp < 0) {
					return res + 0.15;
				}
				if (temp > 0) {
					return res - 0.15;
				}
				return res;
			},
			result: {
				player(player) {
					let cards = player.getCards("hs", card => {
						return lib.jlsg.ai.aiSpendCardScore(card, player) > 2.5 && card.hasGaintag("jlsg_shayi");
					});
					return cards.length ? 1 : 0;
				},
				target(player, target, card, isLink) {
					let eff = -1.5,
						odds = 1.35,
						num = 1;
					if (isLink) {
						let cache = get.event().getTempCache("sha_result", "eff");
						if (typeof cache !== "object" || cache.card !== ai.getCacheKey(card, true)) {
							return eff;
						}
						if (cache.odds < 1.35 && cache.bool) {
							return 1.35 * cache.eff;
						}
						return cache.odds * cache.eff;
					}
					if (
						player.hasSkill("jiu") ||
						player.hasSkillTag("damageBonus", true, {
							target: target,
							card: card,
						})
					) {
						if (
							target.hasSkillTag("filterDamage", null, {
								player: player,
								card: card,
								jiu: true,
							})
						) {
							eff = -0.5;
						} else {
							num = 2;
							if (get.attitude(player, target) > 0) {
								eff = -7;
							} else {
								eff = -4;
							}
						}
					}
					if (
						!player.hasSkillTag(
							"directHit_ai",
							true,
							{
								target: target,
								card: card,
							},
							true
						)
					) {
						odds -=
							0.7 *
							target.mayHaveShan(
								player,
								"use",
								target.getCards("h", i => {
									return i.hasGaintag("sha_notshan");
								}),
								"odds"
							);
					}
					get.event().putTempCache("sha_result", "eff", {
						bool: target.hp > num && get.attitude(player, target) > 0,
						card: ai.getCacheKey(card, true),
						eff: eff,
						odds: odds,
					});
					return odds * eff;
				},
			},
			tag: {
				respond: 1,
				respondShan: 1,
				damage(card) {
					if (game.hasNature(card, "poison")) {
						return;
					}
					return 1;
				},
				natureDamage(card) {
					if (game.hasNature(card, "linked")) {
						return 1;
					}
				},
				fireDamage(card, nature) {
					if (game.hasNature(card, "fire")) {
						return 1;
					}
				},
				thunderDamage(card, nature) {
					if (game.hasNature(card, "thunder")) {
						return 1;
					}
				},
				poisonDamage(card, nature) {
					if (game.hasNature(card, "poison")) {
						return 1;
					}
				},
			},
		},
		group: "jlsg_shayi_mark",
		subSkill: {
			mark: {
				audio: "jlsg_shayi",
				trigger: {
					player: ["phaseUseBegin", "phaseUseAfter"],
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					if (event.triggername == "phaseUseBegin") {
						player.logSkill("jlsg_shayi");
						await player.draw();
						let cards = player.getCards("h", { color: "black" });
						if (cards.length) {
							player.addGaintag(cards, "jlsg_shayi");
						}
					} else {
						let cards = player.getCards("hs", card => {
							return card.hasGaintag("jlsg_shayi");
						});
						if (cards.length) {
							await player.removeGaintag("jlsg_shayi", cards);
						}
					}
				},
			},
		},
	},
	jlsg_zhenhun: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		selectTarget: -1,
		async content(event, trigger, player) {
			const targets = game.filterPlayer(i => i != player);
			for (const target of targets) {
				target.addTempSkill("jlsg_zhenhun_debuff", "phaseUseAfter");
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 4;
			},
			result: {
				player(player) {
					let num = 0;
					for (const target of game.filterPlayer(i => i != player)) {
						const skills = target.getSkills(null, false, false).filter(i => get.is.locked(i) && !i.charlotte && !i.persevereSkill).length;
						const harm = lib.jlsg.ai.aiAttitude(player, target) < 0 ? 1 : -1;
						num += (skills ? Math.min(skills, 3) : 1) * harm;
					}
					return num > 1 ? Math.min(num / 2, 3) : 0;
				},
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "disrupt");
				},
			},
			threaten: 1.3,
		},
		subSkill: {
			debuff: {
				charlotte: true,
				init(player, skill) {
					player.addSkillBlocker(skill);
				},
				onremove(player, skill) {
					player.removeSkillBlocker(skill);
				},
				mark: true,
				intro: {
					content(storage, player, skill) {
						const list = player.getSkills(null, false, false).filter(function (i) {
							return get.info(skill).skillBlocker(i, player);
						});
						if (list.length) {
							return "你不处于濒死时不能使用【桃】<br>失效技能：" + get.translation(list);
						}
						return "你不处于濒死时不能使用【桃】";
					},
				},
				skillBlocker(skill, player) {
					if (!lib.skill[skill]) {
						return false;
					}
					return !lib.skill[skill].equipSkill && !lib.skill[skill].charlotte && !lib.skill[skill].persevereSkill && !get.is.locked(skill, player);
				},
				mod: {
					cardEnabled(card, player) {
						if (player != get.event().dying && card.name == "tao") {
							return false;
						}
					},
					cardSavable(card, player) {
						if (player != get.event().dying && card.name == "tao") {
							return false;
						}
					},
				},
			},
		},
	},
	jlsg_yinshi: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "damageBegin4",
		},
		filter(event) {
			return event.num > 0;
		},
		forced: true,
		async content(event, trigger, player) {
			await player.draw({ num: trigger.num });
			if (!game.hasNature(trigger, "thunder")) {
				trigger.cancel();
			}
		},
		ai: {
			nofire: true,
			nodamage: true,
			effect: {
				target(card, player, target, current) {
					if (get.tag(card, "damage")) {
						if (get.tag(card, "thunderDamage")) {
							return [1, 0.3];
						}
						return [0, 0.3];
					}
				},
			},
		},
	},

	jlsg_zhitian: {
		unique: true,
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "phaseBegin",
		},
		forced: true,
		async content(event, trigger, player) {
			const characterList = lib.jlsg.characterList.slice().randomSort();
			for (const current of game.filterPlayer2()) {
				characterList.removeArray(get.nameList(current));
			}
			const map = {};
			for (const name of characterList) {
				if (name.indexOf("zuoci") > -1 || name.indexOf("xushao") > -1) {
					continue;
				}
				const skills = get.character(name).skills || [];
				for (const skill of skills) {
					if (lib.jlsg.skillDisabled(skill, player)) {
						continue;
					} else if (Object.values(map).flat().includes(skill)) {
						continue;
					}
					map[name] ??= [];
					map[name].add(skill);
				}
				if (Object.keys(map).length >= 3) {
					break;
				}
			}
			if (!Object.keys(map).length) {
				return;
			}
			const info = Object.entries(map);
			const result = await player
				.chooseControl(info.flatMap(i => i[1]))
				.set("dialog", ["选择一个技能", [info.map(i => i[0]), "character"]])
				.set("ai", function () {
					const controls = get.event().controls;
					let best = 0,
						score = -Infinity;
					for (let i = 0; i < controls.length; i++) {
						const val = lib.jlsg.ai.aiSkillValue(controls[i], get.player());
						if (val > score) {
							score = val;
							best = i;
						}
					}
					return best;
				})
				.forResult();
			const { targets } = await player
				.chooseTarget(true)
				.set("prompt2", "将所有手牌交给一名角色")
				.set("ai", function (target) {
					const player = get.player();
					if (target === player) {
						return player.hp > 1 ? 6 : -10;
					}
					return lib.jlsg.ai.aiAttitude(player, target) + lib.jlsg.ai.aiAidScore(player, target, "draw", Math.max(1, player.countCards("h"))) * 0.2;
				})
				.forResult();
			if (!targets?.length) {
				return;
			}
			if (targets[0] != player) {
				player.line(targets[0], "green");
			}
			let cards = player.getCards("h");
			await targets[0].gain(cards, player, "giveAuto");
			const character = info.find(([name, skills]) => skills.includes(result.control))[0];
			targets[0].flashAvatar(event.name, character);
			await targets[0].addSkills(result.control);
			await targets[0].loseHp();
		},
	},
	jlsg_zhiji: {
		audio: "ext:极略/audio/skill:3",
		logAudio: index => (typeof index == "number" ? `ext:极略/audio/skill/jlsg_zhiji${index}.mp3` : "ext:极略/audio/skill:3"),
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return player.countDiscardableCards(player, "he", { subtype: "equip1" });
		},
		selectCard: [1, Infinity],
		position: "he",
		filterCard(card) {
			return get.subtype(card) == "equip1";
		},
		filterTarget(card, player, target) {
			return target != player;
		},
		selectTarget() {
			let player = get.player();
			return [1, player.countDiscardableCards(player, "he", { subtype: "equip1" })];
		},
		filterOk() {
			return ui.selected.targets.length <= ui.selected.cards.length;
		},
		prompt: `出牌阶段限一次，你可以弃置任意张武器牌，然后你对至多X名其他角色各造成X点伤害（X为你弃置的牌数）`,
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player()) + 1;
		},
		log: false,
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			player.logSkill(event.name, event.targets, null, null, [get.rand(1, 2)]);
			for (const target of event.targets) {
				await target.damage(event.cards.length, player);
			}
		},
		group: ["jlsg_zhiji_damage"],
		subSkill: {
			damage: {
				audio: "ext:极略/audio/skill/jlsg_zhiji3.mp3",
				trigger: {
					player: ["damageEnd", "phaseZhunbeiBegin"],
				},
				filter(event, player) {
					if (event.name == "damage") {
						return true;
					}
					return player.isDamaged();
				},
				check(event, player) {
					return !player.hasSkillTag("nogain");
				},
				prompt: `掷戟：是否从从牌堆或弃牌堆中、场上的随机获得一张武器牌，然后你弃置一张非装备牌。`,
				async content(event, trigger, player) {
					let bool,
						position = ["pile", "target"];
					while (position.length) {
						let card,
							o = position.randomGet();
						if (o == "pile") {
							card = get.cardPile(i => get.subtype(i) == "equip1");
							if (card) {
								await player.gain(card, "gain2");
								bool = true;
								break;
							}
						} else {
							const targets = game.filterPlayer(function (current) {
								return current != player && current.getEquips(1).length > 0;
							});
							if (targets.length) {
								const target = targets.randomGet();
								await player.gain(target.getEquips(1)[0], target, "give", "bySelf");
								bool = true;
								break;
							}
						}
						position.remove(o);
					}
					if (bool) {
						if (player.countDiscardableCards(player, "h", i => get.type(i) != "equip")) {
							await player.chooseToDiscard(true, "h", function (card, player) {
								return get.type(card) != "equip";
							});
						}
					} else {
						player.chat(`你们把武器藏哪了！`);
					}
				},
				ai: {
					maixie: true,
					maixie_hp: true,
					effect: {
						target(card, player, target) {
							const card1 = get.cardPile(i => get.subtype(i) == "equip1");
							const card2 = game.filterPlayer(function (current) {
								return current != target && current.getEquips(1).length > 0;
							});
							if (!card1 && !card2.length) {
								return;
							}
							if (get.tag(card, "damage")) {
								if (player.hasSkillTag("jueqing", false, target)) {
									return [1, -1];
								}
								if (!target.hasFriend()) {
									return;
								}
								let num = 0.5;
								if (get.attitude(player, target) > 0) {
									if (player.needsToDiscard()) {
										num = 0.35;
									} else {
										num = 0.25;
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
		},
		ai: {
			order(item, player) {
				if (
					game.hasPlayer(i => i != player && get.damageEffect(i, player, player) > 0) &&
					player.hasCard(i => {
						return get.subtype(i) == "equip1" && (get.value(i, player) < 9 || get.useful(i, player) < 8);
					}, "he")
				) {
					return 10;
				} else {
					return 0;
				}
			},
			result: {
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "attack") - 1.5;
				},
			},
			tag: {
				damage: 1,
			},
		},
	},
	jlsg_yuanhua: {
		audio: "ext:极略/audio/skill:2",
		mark: true,
		intro: {
			content: "已移出游戏#张【桃】",
		},
		onremove: true,
		trigger: {
			player: "gainAfter",
			global: "loseAsyncAfter",
		},
		getIndex(event, player) {
			if (event.getg && typeof event.getg === "function") {
				return event.getg(player);
			}
			return event.cards;
		},
		filter(event, player, triggername, card) {
			return card.name == "tao";
		},
		forced: true,
		async content(event, trigger, player) {
			const card = event.indexedData;
			if (player.isDamaged()) {
				await player.recover();
			}
			await player.draw(2, "nodelay");
			game.log(player, "将", card, "移出游戏");
			await player.lose(card, ui.special);
			player.addMark("jlsg_yuanhua", 1, false);
		},
	},
	jlsg_guiyuan: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		selectTarget: -1,
		filterTarget(card, player, target) {
			return target != player;
		},
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			await player.loseHp(1);
			event.targets.sortBySeat();
			for (const target of event.targets) {
				const cards = target.getGainableCards(player, "he", card => card.name == "tao");
				if (cards.length) {
					await target
						.chooseToGive(player, `请交给${get.translation(player)}一张【桃】`, true)
						.set("filterCard", card => get.event().tao.includes(card))
						.set("tao", cards);
				}
			}
			let card = get.cardPile("tao");
			if (card) {
				await player.gain(card, "gain2", "log");
			}
		},
		global: "jlsg_guiyuan_ai",
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support") + 3;
			},
			result: {
				player(player) {
					const tao = [...ui.cardPile.childNodes, ...ui.discardPile.childNodes].filter(card => card.name == "tao").length;
					if (!tao || player.hp <= 1 || lib.jlsg.ai.aiNeedDefend(player)) {
						return 0;
					}
					const foesWithTao = game.filterPlayer(current => current !== player && lib.jlsg.ai.aiAttitude(player, current) < 0 && current.countCards("he", "tao")).length;
					return 0.5 + Math.min(foesWithTao, 2) * 0.5;
				},
			},
		},
	},
	jlsg_guiyuan_ai: {
		charlotte: true,
		ai: {
			nokeep: true,
			skillTagFilter(player) {
				if (!game.hasPlayer(p => p.hasSkill("jlsg_guiyuan") && get.attitude(player, p) < 2)) {
					return false;
				}
			},
		},
	},
	jlsg_chongsheng: {
		skillAnimation: true,
		animationColor: "gray",
		limited: true,
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "dying",
		},
		check(event, player) {
			if (get.attitude(player, event.player) < 1) {
				return false;
			}
			if (
				player.countCards("hs", function (card) {
					let mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
					if (mod2 != "unchanged") {
						return mod2;
					}
					let mod = game.checkMod(card, player, event.player, "unchanged", "cardSavable", player);
					if (mod != "unchanged") {
						return mod;
					}
					let savable = get.info(card).savable;
					if (typeof savable == "function") {
						savable = savable(card, player, event.player);
					}
					return savable;
				}) >=
				1 - event.player.hp
			) {
				return false;
			}
			if (event.player == player || event.player == get.zhu(player)) {
				return true;
			}
			return !player.hasUnknown();
		},
		filter(event, player) {
			return event.player.hp <= 0;
		},
		logTarget: "player",
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			let num = player.getStorage("jlsg_yuanhua", 1);
			let gainMaxHp = num - trigger.player.maxHp;
			if (gainMaxHp > 0) {
				await trigger.player.gainMaxHp(gainMaxHp);
			} else if (gainMaxHp < 0) {
				await trigger.player.loseMaxHp(-gainMaxHp);
			}
			await trigger.player.recoverTo(trigger.player.maxHp);
			if (!trigger.player.isAlive() || !trigger.player.group || trigger.player.group == "unknown" || trigger.player.isUnseen(0)) {
				return;
			}
			const group = trigger.player.group;
			let list = lib.jlsg.characterList.filter(c => get.character(c, 1) == group);
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				list.removeArray(get.nameList(current));
			}
			list = list.randomGets(3);
			if (!list.length) {
				return;
			}
			const result = await trigger.player
				.chooseButton()
				.set("ai", function (button) {
					const dying = get.event().dying;
					return get.rank(button.link, true) - get.character(button.link, 2) - (get.rank(dying.name1, true) - get.character(dying.name1, 2));
				})
				.set("dying", trigger.player)
				.set("createDialog", ["将武将牌替换为一名角色", [list, "character"]])
				.forResult();
			if (result.bool) {
				await trigger.player.reinitCharacter(trigger.player.name, result.links[0], false);
			}
		},
	},
	jlsg_qinyin: {
		audio: "ext:极略/audio/skill:2",
		logAudio: index => (typeof index === "number" ? [`ext:极略/audio/skill/jlsg_qinyin${index}.mp4`] : "ext:极略/audio/skill:2"),
		trigger: {
			player: "phaseDiscardBefore",
		},
		async cost(event, trigger, player) {
			const choiceList = ["摸两张牌，然后令所有角色各失去1点体力。", "弃两张牌，然后令所有角色各恢复1点体力。"],
				list = ["选项一", "选项二", "cancel2"];
			if (player.countDiscardableCards(player, "he") < 2) {
				list.remove("选项二");
				choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
			}
			const usedYeyan = player.hasAllHistory("useSkill", e => lib.translate[e.skill] == "业炎");
			const result = await player
				.chooseControl({
					prompt: `###${get.prompt(event.skill)}###跳过弃牌阶段并执行一项${usedYeyan ? "，然后你可以再执行一次相同的失去/回复体力效果" : ""}`,
					controls: list,
					choiceList,
					ai(event, player) {
						const { controls } = get.event();
						let lose = lib.jlsg.ai.aiSupportScore(player, player, "draw", 2),
							recover = 0;
						for (const target of game.filterPlayer()) {
							lose += lib.jlsg.ai.aiDamageScore(player, target, 1);
							recover += lib.jlsg.ai.aiAidScore(player, target, "recover", 1);
						}
						if (player.needsToDiscard()) {
							recover += 2;
						}
						if (lib.jlsg.ai.aiNeedDefend(player)) {
							lose -= 3;
						}
						if (lose > recover && lose > 0) {
							return 0;
						}
						if (recover > lose && recover > 0 && controls.length > 2) {
							return 1;
						}
						return "cancel2";
					},
				})
				.forResult();
			event.result = {
				bool: typeof result?.index === "number" && result.control !== "cancel2",
				cost_data: result?.control,
			};
		},
		popup: false,
		async content(event, trigger, player) {
			trigger.cancel();
			const { cost_data: control } = event;
			let players = game.filterPlayer().sortBySeat();
			if (control === "选项一") {
				await player.draw({ num: 2 });
				player.logSkill("jlsg_qinyin", null, null, null, [2]);
				await game.doAsyncInOrder(players, async target => await target.loseHp(1));
			} else if (control === "选项二") {
				await player.chooseToDiscard({ position: "he", selectCard: [2, 2], forced: true });
				player.logSkill("jlsg_qinyin", null, null, null, [1]);
				await game.doAsyncInOrder(players, async target => await target.recover(1));
			}
			const usedYeyan = player.hasAllHistory("useSkill", e => lib.translate[e.skill] == "业炎");
			if (!player.isIn() || !usedYeyan) {
				return;
			}
			let prompt = `###是否再次触发〖业炎〗?###`,
				choice = false;
			players = game.filterPlayer().sortBySeat();
			if (control === "选项一") {
				prompt += "令所有角色各失去1点体力";
				choice = players.reduce((sum, target) => sum + (get.effect(target, { name: "losehp" }, player, player) * (players.length - target.getSeatNum() - 1)) / players.length, 0) > 0;
			} else {
				prompt += "令所有角色各恢复1点体力";
				choice = players.reduce((sum, target) => sum + (get.recoverEffect(target, player, player) * (players.length - target.getSeatNum() - 1)) / players.length, 0) > 0;
			}
			const result = await player.chooseBool({ prompt, choice }).forResult();
			if (!result?.bool) {
				return;
			}
			if (control === "选项一") {
				await game.doAsyncInOrder(players, async target => await target.loseHp(1));
			} else {
				await game.doAsyncInOrder(players, async target => await target.recover(1));
			}
		},
	},
	jlsg_yeyan: {
		limited: true,
		mark: true,
		marktext: "炎",
		intro: {
			content: "limited",
		},
		audio: "ext:极略/audio/skill:3",
		enable: "phaseUse",
		complexSelect: true,
		selectCard: [1, 4],
		filterCard: lib.filter.cardDiscardable,
		check(card) {
			let result;
			let red = ui.selected.cards.filter(c => get.color(c) == "red").length;

			let black = ui.selected.cards.filter(c => get.color(c) == "black").length;
			if (get.color(card) == "red") {
				result =
					game
						.filterPlayer()
						.map(p => get.damageEffect(p, get.player(), get.player(), "fire"))
						.sort((a, b) => b - a)
						.slice(0, black)
						.reduce((a, b) => a + Math.max(b, 0), 0) - get.value(card);
			} else if (get.color(card) == "black") {
				result = game
					.filterPlayer()
					.map(p => get.damageEffect(p, get.player(), get.player(), "fire") * (red + 1))
					.sort((a, b) => b - a)[black];
				result = result || 0;
				result = Math.max(result, 0);
				result -= get.value(card);
			} else {
				result = -get.value(card) / 3;
			}
			return result;
		},
		selectTarget() {
			return [1, 1 + ui.selected.cards.filter(c => get.color(c) == "black").length];
		},
		filterTarget: lib.filter.all,
		animationColor: "metal",
		skillAnimation: "legend",
		multitarget: true,
		multiline: true,
		line: "fire",
		forceDie: true,
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			let cnt = event.cards.filter(c => get.color(c, player) == "red").length + 1;
			if (cnt * event.targets.length >= 5) {
				await player.loseHp(3);
			}
			await game.doAsyncInOrder(event.targets, async target => await target.damage({ num: cnt, nature: "fire" }));
		},
		ai: {
			order: 6,
			fireattack: true,
			result: {
				player(player) {
					const foes = game.filterPlayer(p => lib.jlsg.ai.aiAttitude(player, p) < 0).length;
					if (foes < 2 || (player.hp <= 3 && lib.jlsg.ai.aiNeedDefend(player))) {
						return -5;
					}
					return foes >= 3 ? 5 : 2;
				},
				target(player, target) {
					if (target.hasSkillTag("nofire")) {
						return 0;
					} else if (lib.config.mode == "versus") {
						return -1;
					}
					return -lib.jlsg.ai.aiTargetScore(player, target, "attack") / 10;
				},
			},
		},
	},
	jlsg_qianqi: {
		audio: "ext:极略/audio/skill:4",
		logAudio: index => (typeof index === "number" ? `ext:极略/audio/skill/jlsg_qianqi${index}.mp3` : "ext:极略/audio/skill:4"),
		mod: {
			targetInRange(card) {
				if (card?.storage?.jlsg_qianqi) {
					return true;
				}
			},
			cardUsable(card, player) {
				if (card?.storage?.jlsg_qianqi) {
					return Infinity;
				}
			},
		},
		marktext: "骑",
		intro: {
			content: "mark",
		},
		enable: "chooseToUse",
		viewAsFilter(player) {
			return player.countMark("jlsg_qianqi") > 0;
		},
		viewAs: {
			name: "sha",
			storage: { jlsg_qianqi: true },
		},
		selectCard: -1,
		filterCard() {
			return false;
		},
		prompt: "弃置一枚「千骑」标记，视为使用一张无距离次数限制且不计入次数的【杀】",
		async precontent(event, trigger, player) {
			player.logSkill("jlsg_qianqi", null, null, null, [get.rand(1, 2)]);
			if (event.getParent().addCount != false) {
				event.getParent().addCount = false;
			}
			player.removeMark("jlsg_qianqi", 1);
		},
		log: false,
		group: ["jlsg_qianqi_start", "jlsg_qianqi_lose"],
		subSkill: {
			start: {
				trigger: {
					player: "enterGame",
					global: "phaseBefore",
				},
				filter(event) {
					return event.name != "phase" || game.phaseNumber == 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					player.logSkill("jlsg_qianqi", null, null, null, [get.rand(3, 4)]);
					let defend = get.cardPile(card => get.subtype(card, player) == "equip3"),
						attack = get.cardPile(card => get.subtype(card, player) == "equip4");
					if (defend || attack) {
						const next = player.gain(
							[defend, attack].filter(i => i),
							"draw2"
						);
						await next;
						let cards = next.cards;
						for (let card of cards) {
							player.$give(card, player, false);
							await player.equip(card);
						}
					}
				},
			},
			lose: {
				audio: "jlsg_qianqi_start",
				trigger: {
					global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				getIndex(event, player) {
					return game
						.filterPlayer(current => {
							let evt = event.getl?.(current);
							return evt?.es?.some(card => ["equip3", "equip4"].includes(get.subtype(card, current)));
						})
						.sortBySeat();
				},
				filter(event, player, triggername, target) {
					return target;
				},
				forced: true,
				async content(event, trigger, player) {
					player.addMark("jlsg_qianqi", 2);
				},
			},
		},
		ai: {
			respondSha: true,
			skillTagFilter(player) {
				return player.countMark("jlsg_qianqi");
			},
		},
	},
	jlsg_juechen: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			source: "damageBegin2",
		},
		filter(event, player) {
			return event.card?.name == "sha" && event.player != player;
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseControlList([`改为其失去${trigger.num}点体力`, `改为其失去1点体力上限`])
				.set("prompt", get.prompt(event.skill, trigger.player))
				.set("ai", (event, player) => {
					const trigger = event.getTrigger(),
						target = trigger.player,
						hpLoss = lib.jlsg.ai.aiDamageScore(player, target, trigger.num),
						damage = lib.jlsg.ai.aiDamageScore(player, target, trigger.num, trigger.nature),
						maxLoss = lib.jlsg.ai.aiAttitude(player, target) < 0 ? 1.5 + (target.hp <= 2 ? 1 : 0) : -3;
					if (hpLoss > damage && hpLoss > 0) {
						return 0;
					}
					return maxLoss > Math.max(hpLoss, damage) && maxLoss > 0 ? 1 : "cancel2";
				})
				.forResult();
			event.result = {
				bool: result && result.control != "cancel2",
				cost_data: result?.index,
			};
		},
		async content(event, trigger, player) {
			trigger.cancel();
			const { cost_data: index } = event;
			if (index == 0) {
				await trigger.player.loseHp(trigger.num);
			} else {
				await trigger.player.loseMaxHp();
			}
		},
		ai: {
			ignoreSkill: true,
			skillTagFilter(player, tag, arg) {
				if (!arg || arg.isLink || !arg.card || arg.card.name != "sha") {
					return false;
				}
				if (!arg.target || get.attitude(player, arg.target) >= 0) {
					return false;
				}
			},
		},
	},
	jlsg_luocha: {
		audio: "ext:极略/audio/skill:2",
		initList() {
			const characterList = lib.jlsg.characterList.slice();
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				characterList.removeArray(get.nameList(current));
			}
			_status.jlsg_luocha_list = [];
			_status.jlsg_luocha_list_hidden = [];
			for (const c of characterList) {
				let list = (get.character(c).skills ?? []).filter(s => lib.skill[s] && lib.translate[s] && lib.translate[s + "_info"]);
				_status.jlsg_luocha_list.addArray(list.filter(s => lib.skill[s].shaRelated));
				_status.jlsg_luocha_list_hidden.addArray(list.filter(s => get.plainText(get.skillInfoTranslation(s, get.player())).includes("【杀】")));
			}
		},
		trigger: {
			player: "enterGame",
			global: ["phaseBefore", "dying"],
		},
		forced: true,
		filter(event, player, name) {
			if (name == "dying") {
				return event.player != player;
			}
			return event.name != "phase" || game.phaseNumber == 0;
		},
		async content(event, trigger, player) {
			if (!_status.jlsg_luocha_list || !_status.jlsg_luocha_list_hidden) {
				get.info("jlsg_luocha").initList();
			}
			let num = event.triggername == "dying" ? 1 : 3;
			if (num == 1) {
				await player.draw(2);
			}
			if (!_status.jlsg_luocha_list.length && !_status.jlsg_luocha_list_hidden.length) {
				game.log("没有可以获得的技能了");
			} else {
				let list1 = _status.jlsg_luocha_list.filter(s => !player.hasSkill(s)).randomSort(),
					list2 = _status.jlsg_luocha_list_hidden.filter(s => !player.hasSkill(s)).randomSort();
				let skills = list1
					.concat(list2)
					.unique()
					.filter(skill => !lib.jlsg.skillDisabled(skill, player));
				if (!skills.length) {
					game.log("没有可以获得的技能了");
				} else {
					await player.addSkills(skills.randomGets(num));
				}
			}
			await game.delayx();
		},
	},
	jlsg_shajue: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		position: "h",
		selectCard: -1,
		filterCard: lib.filter.all,
		filterTarget(card, player, target) {
			if (target === player) {
				return false;
			}
			return player.canUse(get.autoViewAs({ name: "sha" }, "unsure"), target, false, false);
		},
		async precontent(event, trigger, player) {
			await player.loseHp(1);
		},
		discard: false,
		lose: false,
		async content(event, trigger, player) {
			let hs = event.cards.slice();
			player.addGaintag(hs, event.name);
			while (hs.length) {
				hs = hs.filter(card => player.hasCards("h", cardx => cardx === card));
				const cards = hs.randomRemove(1);
				if (!cards.length || !event.target.isIn()) {
					return;
				}
				const sha = get.autoViewAs(
					{
						name: "sha",
						nature: lib.inpile_nature.concat(undefined).randomGet(),
						storage: {
							jlsg_shajue: true,
						},
					},
					cards
				);
				if (player.canUse(sha, event.target, false, false)) {
					await player.useCard({
						card: sha,
						cards,
						targets: [event.target],
					});
				} else {
					await player.loseToDiscardpile(cards);
				}
			}
		},
		ai: {
			threaten: 2.5,
			unequip: true,
			skillTagFilter(player, tag, arg) {
				if (!arg || !arg.card || !arg.card.storage || !arg.card.storage.jlsg_shajue) {
					return false;
				}
			},
			order() {
				return get.order({ name: "sha" }) - 0.1;
			},
			result: {
				target(player, target) {
					if (lib.jlsg.ai.aiAttitude(player, target) >= 0) {
						return 0;
					}
					return -lib.jlsg.ai.aiTargetScore(player, target, "attack") / 10;
				},
			},
		},
	},
	jlsg_guiqu: {
		mod: {
			maxHandcard(player, num) {
				return get.info("jlsg_guiqu").getSkills(player).length;
			},
		},
		audio: "ext:极略/audio/skill:2",
		enable: "chooseToUse",
		getSkills(player) {
			return player.getSkills(null, false, false).filter(s => lib.translate[s] && lib.translate[s + "_info"] && lib.skill[s] && !lib.skill[s].nopopup && !lib.skill[s].charlotte && !lib.skill[s].equipSkill);
		},
		filter(event, player) {
			return player.isDying() && event.filterCard({ name: "tao" }, player, event) && get.info("jlsg_guiqu").getSkills(player).length > 1;
		},
		hiddenCard(player, name) {
			return player.isDying() && name === "tao" && get.info("jlsg_guiqu").getSkills(player).length > 1;
		},
		chooseButton: {
			dialog(event, player) {
				let dialog = ui.create.dialog("鬼躯", "hidden");
				let table = document.createElement("div");
				table.classList.add("add-setting");
				table.style.margin = "0";
				table.style.width = "100%";
				table.style.position = "relative";
				let skills = get.info("jlsg_guiqu").getSkills(player);
				// skills = skills.remove('jlsg_guiqu');
				for (let s of skills) {
					let td = ui.create.div(".shadowed.reduce_radius.pointerdiv.tdnode");
					td.innerHTML = "<span>" + lib.translate[s] + "</span>";
					td.link = s;
					td.addEventListener(lib.config.touchscreen ? "touchend" : "click", ui.click.button);
					table.appendChild(td);
					dialog.buttons.add(td);
				}
				dialog.content.appendChild(table);
				dialog.add("　");
				return dialog;
			},
			check({ link: skill }) {
				if (skill === "jlsg_guiqu") {
					return 0.0114514;
				}
				return 100 - get.skillRank(skill, "outin");
			},
			backup(links) {
				const backup = get.copy(get.info("jlsg_guiqu_backup"));
				backup.skill = links[0];
				return backup;
			},
			prompt(links, player) {
				return `失去〖${get.translation(links[0])}〗,视为使用一张【桃】`;
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_guiqu",
				viewAs: {
					name: "tao",
					isCard: true,
				},
				selectCard: -1,
				filterCard: () => false,
				async precontent(event, _, player) {
					const skill = get.info(event.result.skill).skill;
					if (skill) {
						await player.removeSkills(skill);
					}
				},
			},
		},
		ai: {
			order: 0.1,
			result: {
				player(player) {
					if (get.event().dying) {
						return get.attitude(player, get.event().dying);
					}
					return 1;
				},
			},
		},
	},
	jlsg_shenfu: {
		marktext: "赋",
		intro: {
			content(storage, player, name) {
				let suits = storage.slice();
				while (suits.length < 4) {
					suits.push(null);
				}
				suits.unshift("_");
				return suits
					.reverse()
					.map(s => {
						if (!s) {
							return "s";
						}
						if (s == "none") {
							return "无";
						}
						return get.translation(s);
					})
					.join(" ");
			},
		},
		audio: "ext:极略/audio/skill:3",
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (player.countCards("h") >= 4) {
				return false;
			}
			const evt = event.getl(player);
			return evt?.hs?.length;
		},
		frequent: true,
		async content(event, trigger, player) {
			await player.drawTo(4);
			let cards = trigger.getl(player).hs;
			let suit = get.suit(cards, player);
			if (!suit) {
				return;
			}
			let storage = player.getStorage(event.name, []);
			storage.unshift(suit);
			if (storage.length > 4) {
				storage = storage.slice(0, 4);
			}
			player.setStorage(event.name, storage, true);
			storage = new Set(storage);
			if (storage.size == 4) {
				const result = await player
					.chooseTarget({
						prompt: `###${get.prompt(event.name)}###对一名角色造成1点雷电伤害`,
						ai(target) {
							return lib.jlsg.ai.aiOffenseScore(get.player(), target, 1, "thunder");
						},
					})
					.forResult();
				if (result?.bool && result.targets?.length) {
					await result.targets[0].damage("thunder");
				}
			}
		},
		ai: {
			noh: true,
		},
	},
	jlsg_lvezhen: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			source: "damageSource",
		},
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			const phaseUse = event.getParent("phaseUse");
			if (!phaseUse || phaseUse.name != "phaseUse" || phaseUse.player != player) {
				return false;
			}
			return event.player.isIn() && event.player.countCards("he") > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.gainPlayerCard(trigger.player, "he")
				.set("prompt", "掠阵：是否获得" + get.translation(trigger.player) + "的一张牌并翻面？")
				.set("prompt2", "然后若你背面朝上，你可以结束当前回合")
				.set("chooseonly", true)
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			await player.gain(event.cards, trigger.player);
			await player.turnOver();
			const phase = trigger.getParent("phase", true);
			const target = _status.currentPhase || phase.player;
			if (player.isTurnedOver() && phase && !phase.finished) {
				const result = await player
					.chooseBool("掠阵：是否结束" + get.translation(target) + "的回合")
					.set("ai", (event, player) => lib.jlsg.ai.aiTargetScore(player, get.event().target, "control") > 0)
					.set("target", target)
					.forResult();
				if (result.bool) {
					player.logSkill("jlsg_lvezhen", target);
					phase.num = phase.phaseList.length;
					phase.step = 11;
					game.log(target, "的回合结束了");
				}
			}
		},
	},
	jlsg_youlong: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return event.player != player;
		},
		forced: true,
		async content(event, trigger, player) {
			await player.draw();
			const next = game.createEvent("phaseUse", false, event);
			next.player = player;
			next.setContent("phaseUse");
			await next;
		},
	},
	jlsg_danjing: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["damageEnd", "loseHpEnd", "loseMaxHpEnd", "loseAfter"],
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			if (!game.hasPlayer(current => current != player)) {
				return false;
			}
			if (event.name !== "lose" && event.name !== "loseAsync") {
				return true;
			}
			return event.type == "discard" && event.getl(player)?.cards2?.length;
		},
		async cost(event, trigger, player) {
			const map = {
				damage: `受到${trigger.num}点伤害`,
				loseHp: `失去${trigger.num}点体力`,
				loseMaxHp: `减少${trigger.num}点体力上限`,
				lose: `弃置${trigger.getl?.(player)?.cards2?.length}张牌`,
				loseAsync: `弃置${trigger.getl?.(player)?.cards2?.length}张牌`,
			};
			event.result = await player
				.chooseTarget({
					prompt: `###${get.prompt(event.skill)}###选择一名角色，令其${map[trigger.name]}。`,
					filterTarget(_, player, target) {
						if (target === player) {
							return false;
						}
						const name = get.event().soucreEventName;
						if (name !== "lose" && name !== "loseAsync") {
							return true;
						}
						return target.hasDiscardableCards(target, "he");
					},
					ai(target) {
						const { soucreEventName: name, player } = get.event();
						if (name === "damage") {
							return get.damageEffect(target, target, player);
						} else if (name === "loseHp") {
							return get.effect(target, { name: "losehp" }, target, player);
						} else if (name === "loseMaxHp") {
							return -lib.jlsg.ai.aiAttitude(player, target) * (1 + (target.hp <= 2 ? 1 : 0));
						}
						return get.effect(target, { name: "guohe_copy2" }, target, player);
					},
					soucreEventName: trigger.name,
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			switch (trigger.name) {
				case "damage":
					await target.damage({ num: trigger.num, nosource: true });
					break;
				case "loseHp":
					await target.loseHp(trigger.num);
					break;
				case "loseMaxHp":
					await target.loseMaxHp(trigger.num);
					break;
				case "lose":
				case "loseAsync": {
					let num = trigger.getl(player).cards2.length;
					num = Math.min(num, target.countDiscardableCards(target, "he"));
					if (num === 0) {
						break;
					}
					await target.chooseToDiscard({
						selectCard: [num, num],
						position: "he",
						forced: true,
					});
					break;
				}
			}
		},
		ai: {
			maixie_defend: true,
		},
	},
	jlsg_zhonghun: {
		limited: true,
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filterTarget: lib.filter.notMe,
		skillAnimation: true,
		animationColor: "thunder",
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const target = event.target;
			await player.loseMaxHp();
			await target.gainMaxHp();
			await target.recover();
			player.setStorage(`${event.name}_effect`, target, true);
			player.markSkillCharacter(`${event.name}_effect`, target, get.translation(event.name), `当${get.translation(target)}受到伤害时，若伤害来源不是你，将此伤害转移给你；你死亡时，${get.translation(target)}获得你的所有技能。`);
			player.addSkill("jlsg_zhonghun_effect");
		},
		ai: {
			threaten: 2,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support");
			},
			result: {
				player(player) {
					if (lib.jlsg.ai.aiNeedDefend(player) || player.maxHp <= 1) {
						return 0;
					}
					const ally = lib.jlsg.ai.aiBestTarget(
						player,
						game.filterPlayer(current => current !== player),
						"support",
						2
					);
					return ally ? 1 + (ally.hp <= 2 ? 1.5 : 0) : 0;
				},
				target(player, target) {
					return lib.jlsg.ai.aiAttitude(player, target) * 3 + (target.hp <= 2 ? 2 : 0) + (target.isDamaged() ? 1 : 0);
				},
			},
		},
		group: ["jlsg_zhonghun_start"],
		subSkill: {
			start: {
				trigger: {
					global: "phaseBefore",
					player: "enterGame",
				},
				filter(event, player) {
					return event.name != "phase" || game.phaseNumber == 0;
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseTarget({
							prompt: get.prompt2("jlsg_zhonghun"),
							filterTarget: lib.filter.notMe,
							ai(target) {
								const player = get.player();
								return lib.jlsg.ai.aiAttitude(player, target) * 3 + (target.hp <= 2 ? 3 : 0) + (target.isDamaged() ? 1 : 0) - 1;
							},
						})
						.forResult();
				},
				popup: false,
				async content(event, trigger, player) {
					player.addExpose(0.4);
					await player.useSkill("jlsg_zhonghun", event.targets);
				},
			},
			effect: {
				locked: false,
				audio: "jlsg_zhonghun",
				trigger: {
					global: "damageBegin3",
					player: "dieBegin",
				},
				filter(event, player) {
					const target = player.getStorage("jlsg_zhonghun_effect", null);
					if (!target?.isIn()) {
						return false;
					}
					if (event.name === "damage") {
						return event.player === target && event.source && event.source !== player;
					}
					return true;
				},
				logTarget(event, player) {
					return player.getStorage("jlsg_zhonghun_effect");
				},
				forced: true,
				async content(event, trigger, player) {
					const [target] = event.targets;
					if (!target?.isIn()) {
						return;
					}
					target.line(player);
					if (trigger.name === "damage") {
						game.log(player, "将", target, "受到的伤害转移给自己");
						trigger.player = player;
					} else {
						const skills = player.getSkills(null, false, false).filter(function (i) {
							const info = get.info(i);
							return info && !info.charlotte;
						});
						if (skills.length) {
							await target.addSkills(skills);
						}
					}
				},
			},
		},
	},
	jlsg_yinyang_s: {
		unique: true,
		derivation: ["jlsg_jiyang", "jlsg_jiyin", "jlsg_xiangsheng"],
		init2(player, skill) {
			let skillx = get.info(skill).getCurrentSkill(player);
			if (!player.hasStorage(skill, skillx)) {
				player.useSkill(skill);
			}
		},
		onremove(player, skill) {
			const skillx = get.info(skill).getCurrentSkill(player);
			player.removeStorage(skill);
			if (player.hasSkill(skillx, null, false, false)) {
				player.removeSkills(skillx);
			}
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["showCharacterEnd", "changeHpAfter", "gainMaxHpAfter", "loseMaxHpAfter"],
		},
		filter(event, player) {
			let skill = get.info("jlsg_yinyang_s").getCurrentSkill(player);
			return !player.hasStorage("jlsg_yinyang_s", skill);
		},
		forced: true,
		delay: false,
		async content(event, trigger, player) {
			const skill = get.info(event.name).getCurrentSkill(player);
			await player
				.changeSkills(
					[skill],
					[player.storage.jlsg_yinyang_s].filter(i => i)
				)
				.set("$handle", lib.jlsg.changeSkillsHandle);
			player.setStorage("jlsg_yinyang_s", skill, true);
		},
		getCurrentSkill(player) {
			let diff = player.hp - player.getDamagedHp();
			if (diff > 0) {
				return "jlsg_jiyang";
			} else if (diff < 0) {
				return "jlsg_jiyin";
			} else {
				return "jlsg_xiangsheng";
			}
		},
	},
	jlsg_jiyang: {
		audio: "ext:极略/audio/skill:2",
		sub: true,
		unique: true,
		thundertext: true,
		init(player) {
			player.addMark("jlsg_jiyang", 3);
		},
		onremove(player, skill) {
			let cards = [],
				num = player.storage[skill];
			player.clearMark(skill);
			while (num > 0) {
				let card = get.cardPile2(function (card) {
					if (cards.includes(card)) {
						return false;
					}
					return get.color(card, false) == "red";
				}, "random");
				num--;
				if (card) {
					cards.add(card);
				} else {
					break;
				}
			}
			if (cards.length) {
				player.gain(cards, "gain2");
			}
		},
		marktext: "阳",
		intro: {
			name: "阳",
			content: "mark",
		},
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (!player.countMark("jlsg_jiyang")) {
				return false;
			}
			const evt = event.getl(player);
			if (!evt || !evt.cards2 || !evt.cards2.length) {
				return false;
			}
			for (const i of evt.cards2) {
				if (get.color(i, player) == "red") {
					return true;
				}
			}
			return false;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt("jlsg_jiyang"))
				.set("prompt2", "令一名角色回复1点体力，若其未受伤则改为加1点体力上限。")
				.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "support"))
				.forResult();
		},
		async content(event, trigger, player) {
			player.removeMark(event.name);
			const target = event.targets[0];
			if (player.ai.shown < target.ai.shown) {
				player.addExpose(0.2);
			}
			if (target.isHealthy()) {
				await target.gainMaxHp();
			} else {
				await target.recover(player);
			}
		},
	},
	jlsg_jiyin: {
		audio: "ext:极略/audio/skill:2",
		sub: true,
		unique: true,
		thundertext: true,
		init(player) {
			player.addMark("jlsg_jiyin", 3);
		},
		onremove(player, skill) {
			let cards = [],
				num = player.storage[skill];
			player.clearMark(skill);
			while (num > 0) {
				let card = get.cardPile2(function (card) {
					if (cards.includes(card)) {
						return false;
					}
					return get.color(card, false) == "black";
				}, "random");
				num--;
				if (card) {
					cards.add(card);
				} else {
					break;
				}
			}
			if (cards.length) {
				player.gain(cards, "gain2");
			}
		},
		marktext: "阴",
		intro: {
			name: "阴",
			content: "mark",
		},
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (!player.countMark("jlsg_jiyin")) {
				return false;
			}
			const evt = event.getl(player);
			if (!evt || !evt.cards2 || !evt.cards2.length) {
				return false;
			}
			for (const i of evt.cards2) {
				if (get.color(i, player) == "black") {
					return true;
				}
			}
			return false;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt("jlsg_jiyin"))
				.set("prompt2", "对一名角色造成1点雷电伤害，若其已受伤则改为减1点体力上限。")
				.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "attack"))
				.forResult();
		},
		async content(event, trigger, player) {
			player.removeMark(event.name);
			const target = event.targets[0];
			if (player.ai.shown < target.ai.shown) {
				player.addExpose(0.2);
			}
			if (target.isHealthy()) {
				await target.damage("thunder", player);
			} else {
				await target.loseMaxHp();
			}
		},
	},
	jlsg_xiangsheng: {
		audio: "ext:极略/audio/skill:2",
		sub: true,
		unique: true,
		thundertext: true,
		init(player) {
			player.addMark("jlsg_xiangsheng", 6);
		},
		onremove(player, skill) {
			let num = player.storage[skill];
			player.clearMark(skill);
			if (num > 0) {
				player.draw(num);
			}
		},
		marktext: "生",
		intro: {
			name: "生",
			content: "mark",
		},
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		getIndex(event, player) {
			const colors = [],
				evt = event.getl(player);
			const cards = evt?.cards2 || [];
			for (let i of cards) {
				let color = get.color(i, player);
				if (color == "black") {
					colors.add("red");
				}
				if (color == "red") {
					colors.add("black");
				}
			}
			return colors;
		},
		filter(event, player, triggername, color) {
			if (!player.countMark("jlsg_xiangsheng") || !color) {
				return false;
			}
			return true;
		},
		frequent: true,
		async cost(event, trigger, player) {
			const { indexedData: color } = event;
			event.result = await player.chooseBool(get.prompt("jlsg_xiangsheng")).set("prompt2", `你可以摸一张${lib.translate[color]}牌`).set("frequentSkill", "jlsg_xiangsheng").forResult();
		},
		async content(event, trigger, player) {
			const { indexedData: color } = event;
			player.removeMark(event.name);
			const card = get.cardPile2(function (card) {
				return get.color(card, false) == color;
			}, "random");
			if (card) {
				await player.gain(card, "gain2");
			}
		},
	},
	jlsg_dingming: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["phaseZhunbeiBegin", "damageEnd"],
			source: "damageSource",
		},
		filter(event, player, name) {
			let target = player;
			if (event.name === "damage") {
				if (name === "damageSource") {
					if (!event.player.isIn() || event.player === player) {
						return false;
					}
					target = event.player;
				} else if (name === "damageEnd" && event.source === player) {
					return false;
				}
			}
			return target.getHp() !== target.getDamagedHp();
		},
		check(event, player) {
			const markCnt = player.countMark(get.info("jlsg_yinyang_s").getCurrentSkill(player)),
				hp = player.getHp(),
				damagedHp = player.getDamagedHp();
			if (hp > damagedHp) {
				return game.hasPlayer(p => lib.jlsg.ai.aiAttitude(player, p) < -1) && damagedHp > 0 && hp - damagedHp <= 3 - markCnt;
			}
			// 自身受损或濒危时以交换体力换取摸牌，不依赖随机波动
			return hp + 1 < damagedHp || markCnt <= 2 || lib.jlsg.ai.aiNeedDefend(player);
		},
		async cost(event, trigger, player) {
			let prompt2 = "";
			if (event.triggername === "damageSource") {
				prompt2 += `令${get.translation(trigger.player)}交换体力值和已损失体力值且你摸X张牌，然后若其`;
			} else {
				prompt2 += `交换体力值和已损失体力值并摸X张牌，然后若你`;
			}
			prompt2 += "的体力多于已损失体力，你减1点体力上限。（X为此次体力值变化量）";
			event.result = await player
				.chooseBool({
					prompt: get.prompt(event.skill, event.player),
					prompt2,
					ai(event, player) {
						const trigger = event.getTrigger();
						if (event.triggername === "damageSource") {
							const target = trigger.player,
								diff = target.getDamagedHp() - target.getHp(),
								att = lib.jlsg.ai.aiAttitude(player, target);
							if (att >= 0) {
								return diff > 0;
							}
							// 对敌方受伤者交换会为其回血，绝不发动；对健康敌人则权衡其掉血收益与自身上限损耗
							if (diff >= 0) {
								return false;
							}
							return lib.jlsg.ai.aiOffenseScore(player, target, -diff) > 2 + (player.hp <= 2 ? 2 : 0);
						}

						const markCnt = player.countMark(get.info("jlsg_yinyang_s").getCurrentSkill(player)),
							hp = player.getHp(),
							damagedHp = player.getDamagedHp();
						if (hp > damagedHp) {
							return game.hasPlayer(p => lib.jlsg.ai.aiAttitude(player, p) < -1) && damagedHp > 0 && hp - damagedHp <= 3 - markCnt;
						}
						return hp + 1 < damagedHp || markCnt <= 2 || lib.jlsg.ai.aiNeedDefend(player);
					},
				})
				.forResult();
			if (event.result?.bool && event.triggername === "damageSource") {
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0] || player;
			// 濒死负体力时 getHp()/getDamagedHp() 默认钳制为 0，须用 raw 值才能精确交换
			let diff = target.getDamagedHp(true) - target.getHp(true);
			await target.changeHp(diff);
			if (target.hp <= 0 && !event.nodying) {
				await game.delayx();
				event._dyinged = true;
				await target.dying(event);
			}
			await player.draw({ num: Math.abs(diff) });
			diff = target.getDamagedHp() - target.getHp();
			if ((target === player && diff < 0) || (target !== player && diff > 0)) {
				await player.loseMaxHp(1);
			}
		},
	},
	jlsg_lianti: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["linkBefore", "enterGame"],
			global: "phaseBefore",
		},
		forced: true,
		delay: false,
		filter(event, player) {
			if (event.name == "link") {
				return player.isLinked();
			}
			return (event.name != "phase" || game.phaseNumber == 0) && !player.isLinked();
		},
		async content(event, trigger, player) {
			if (trigger.name != "link") {
				await player.link(true);
			} else {
				trigger.cancel();
			}
		},
		ai: {
			noLink: true,
			effect: {
				target(card) {
					if (card.name == "tiesuo") {
						return "zeroplayertarget";
					}
				},
			},
		},
		group: ["jlsg_lianti_damage"],
		subSkill: {
			damage: {
				sub: true,
				sourceSkill: "jlsg_lianti",
				audio: "jlsg_lianti",
				trigger: {
					global: "damageEnd",
				},
				filter(event, player) {
					if (!event.hasNature()) {
						return false;
					}
					if (event.player == player) {
						return true;
					}
					return player === _status.currentPhase && event.player.getHistory("damage", evt => evt.hasNature()).indexOf(event) == 0;
				},
				forced: true,
				async content(event, trigger, player) {
					if (trigger.player == player) {
						player.addMark("jlsg_lianti");
						if (!player.hasSkill("jlsg_lianti_effect")) {
							player.addSkill("jlsg_lianti_effect");
						}
						if (player.getRoundHistory("damage", evt => evt.hasNature()).indexOf(trigger) == 0) {
							await player.loseMaxHp(1);
						}
					} else {
						await trigger.player.damage(trigger.num, trigger.source, trigger.nature);
					}
				},
			},
			effect: {
				sub: true,
				sourceSkill: "jlsg_lianti",
				charlotte: true,
				forced: true,
				mark: true,
				intro: {
					markcount(storage, player) {
						return player.countMark("jlsg_lianti");
					},
					content(storage, player) {
						let num = player.countMark("jlsg_lianti");
						return "摸牌阶段摸牌数和手牌上限+" + num;
					},
				},
				mod: {
					maxHandcard(player, num) {
						return num + player.countMark("jlsg_lianti");
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					return !event.numFixed && player.countMark("jlsg_lianti");
				},
				async content(event, trigger, player) {
					trigger.num += player.countMark("jlsg_lianti");
				},
			},
		},
	},
	jlsg_yanlie: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		selectCard() {
			if (ui.selected.targets.length) {
				return [ui.selected.targets.length, Math.min(ui.selected.targets.length + 1, game.players.length - 1)];
			}
			return [1, Infinity];
		},
		filterCard: lib.filter.cardDiscardable,
		check(card) {
			const player = get.player();
			const ai = get.info("jlsg_yanlie").ai.result.target;
			let maxTarget = game.countPlayer(p => ai(player, p) * get.attitude(player, p) > 0);
			if (maxTarget <= ui.selected.cards.length) {
				return 0;
			}
			return lib.jlsg.ai.aiSpendCardScore(card, player) - 4;
		},
		selectTarget() {
			return ui.selected.cards.length;
		},
		filterTarget: lib.filter.notMe,
		complexSelect: true,
		multitarget: true,
		multiline: true,
		line: false,
		delay: false,
		async content(event, trigger, player) {
			await player.useCard(
				{
					name: "tiesuo",
					isCard: true,
					storage: {
						nowuxie: true,
					},
				},
				event.targets
			);
			if (!game.players.some(current => current.isLinked())) {
				return;
			}
			const result = await player
				.chooseTarget(true, (_, player, target) => target.isLinked())
				.set("prompt2", "对一名横置角色造成1点火焰伤害")
				.set("ai", target => lib.jlsg.ai.aiOffenseScore(get.player(), target, 1, "fire"))
				.forResult();
			if (result.bool && result.targets?.length) {
				await result.targets[0].damage("fire");
			}
		},
		ai: {
			order: 7,
			fireDamage: true,
			result: {
				target(player, target) {
					if (target.hasSkillTag("nofire")) {
						return 0;
					}
					if (target.isLinked() && !target.hasSkill("jlsg_lianti")) {
						return -3;
					}
					const att = lib.jlsg.ai.aiAttitude(player, target),
						eff = Math.abs(get.damageEffect(target, player, player, "fire")) / 3;
					return -eff * (player.hasSkill("jlsg_lianti") ? 2 : 1) * (att == 0 ? 0.5 : 1);
				},
			},
		},
	},
	jlsg_fengying: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "drawAfter",
		},
		usable: 4,
		filter(event, player) {
			return player.countSkill("jlsg_fengying") < 4;
		},
		direct: true,
		async content(event, trigger, player) {
			const args = {
				card: get.autoViewAs(
					{
						name: "sha",
						nature: "thunder",
						isCard: true,
						storage: { jlsg_fengying: true },
					},
					[]
				),
				cards: [],
				ai(target) {
					return get.effect_use(target, get.event()._get_card, get.player(), get.player());
				},
				addCount: false,
				nodistance: true,
				//usable已经计数了，这里把手动logSkill加的计数取消掉
				oncard() {
					this.addSkillCount = false;
				},
			};
			const next = player.chooseUseTarget({
				...args,
				prompt: get.prompt2(event.name),
				logSkill: event.name,
			});
			let result = await next.forResult();
			if (!result?.bool) {
				return;
			}
			if (!player.hasHistory("sourceDamage", evt => evt.card?.storage?.[event.name] && evt.getParent(3) === next)) {
				await player.chooseUseTarget({
					prompt: get.prompt(event.name),
					prompt2: "再使用一张雷【杀】",
					...args,
				});
			}
		},
	},
	jlsg_zhiti: {
		onremove: true,
		audio: "ext:极略/audio/skill:2",
		trigger: {
			source: "damageBegin2",
		},
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			return (player.getStorage("jlsg_zhiti", new Map())?.get(event.player) || []).length < 5;
		},
		async cost(event, trigger, player) {
			const record = player.getStorage("jlsg_zhiti", new Map()).get(trigger.player) || [],
				list = ["取其1点体力上限和体力", "取其摸牌阶段的一摸牌数", "取其一个技能", "令其不能使用装备牌", "令其翻面"],
				options = list.filter((_, i) => !record.includes(i)),
				skills = trigger.player.getStockSkills();
			if (!skills.length) {
				options.remove(list[2]);
			}
			if (!options.length) {
				event.result = { bool: false };
				return;
			}
			const result = await player
				.chooseControlList(get.prompt(event.skill, trigger.player), options)
				.set("ai", (event, player) => {
					const controls = get.event().controls,
						target = event.getTrigger().player,
						stock = target.getStockSkills(),
						scores = {
							取其1点体力上限和体力: (player.isDamaged() ? 3 : 1) + (target.hp <= 2 ? 2 : 0) + (target.maxHp <= 2 ? -2 : 0),
							取其摸牌阶段的一摸牌数: 1.5 + (lib.jlsg.ai.aiNeedDefend(player) ? 1.5 : 0),
							取其一个技能: 1 + (stock.length ? Math.max(...stock.map(s => get.skillRank(s, "outin"))) / 3 : 0),
							令其不能使用装备牌: target.countCards("e") * 0.8 + (target.hasSkillTag("maixie") ? 1 : 0),
							令其翻面: 2 + (target.isTurnedOver() ? -3 : 0) + (target.hasSkillTag("maixie") ? -1 : 0),
						};
					let best = 0,
						score = -Infinity;
					for (let i = 0; i < controls.length; i++) {
						const val = scores[controls[i]] ?? 0;
						if (val > score) {
							score = val;
							best = i;
						}
					}
					return best;
				})
				.forResult();
			event.result = {
				bool: result?.control && result?.control != "cancel2",
				targets: [trigger.player],
				cost_data: { choice: options[result?.index], skills },
			};
		},
		async content(event, trigger, player) {
			const [target] = event.targets,
				{ choice, skills } = event.cost_data,
				list = ["取其1点体力上限和体力", "取其摸牌阶段的一摸牌数", "取其一个技能", "令其不能使用装备牌", "令其翻面"],
				storage = player.getStorage(event.name, new Map());
			const record = storage.get(target) || [];
			const num = list.indexOf(choice);
			record.add(num);
			storage.set(target, record);
			player.setStorage(event.name, storage, true);
			game.log(player, "选择了", "#r" + choice);
			switch (num) {
				case 0:
					await target.loseMaxHp();
					await player.gainMaxHp();
					await target.loseHp();
					await player.recover();
					break;
				case 1:
					{
						let storage = target.getStorage("jlsg_zhiti_2", 0);
						storage--;
						target.setStorage("jlsg_zhiti_2", storage, true);
						target.addSkill("jlsg_zhiti_2");
						storage = player.getStorage("jlsg_zhiti_2", 0);
						storage++;
						player.setStorage("jlsg_zhiti_2", storage, true);
						player.addSkill("jlsg_zhiti_2");
					}
					break;
				case 2:
					{
						const result = await player
							.chooseControl(skills)
							.set("ai", (event, player) => {
								let best = get.event().controls[0],
									score = -Infinity;
								for (const skill of get.event().controls) {
									const info = get.info(skill),
										ai = info?.ai;
									if (!info || get.is.empty(info) || info.charlotte || ai?.neg || ai?.halfneg || ai?.combo || ai?.tag?.neg || ai?.tag?.halfneg) {
										continue;
									}
									const val = lib.jlsg.ai.aiSkillValue(skill, player) + get.skillRank(skill, "outin") / 3;
									if (val > score) {
										score = val;
										best = skill;
									}
								}
								return best;
							})
							.set("prompt", `获取${get.translation(target)}一个技能`)
							.forResult();
						if (result?.control && result.control != "cancel2") {
							await target.removeSkills(result.control);
							await player.addSkills(result.control);
						}
					}
					break;
				case 3:
					target.addSkill("jlsg_zhiti_3");
					break;
				case 4:
					await target.turnOver();
					break;
				default:
					break;
			}
			await player.draw({ num: 2 });
		},
		subSkill: {
			2: {
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					markcount(storage) {
						return Math.abs(storage);
					},
					content(storage) {
						let str = "额定摸牌数";
						if (storage > 0) {
							str += `+${storage}`;
						} else {
							str += storage || 0;
						}
						return str;
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					if (event.numFixed) {
						return false;
					}
					return player.getStorage("jlsg_zhiti_2", 0) != 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.getStorage(event.name, 0);
					if (trigger.num < 0) {
						trigger.num = 0;
					}
				},
				ai: {
					halfneg: true,
				},
			},
			3: {
				charlotte: true,
				mark: true,
				intro: {
					content: "不能使用装备牌",
				},
				mod: {
					cardEnabled(card) {
						if (get.type(card) == "equip") {
							return false;
						}
					},
				},
			},
		},
	},
	jlsg_huchi: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		viewAs: {
			name: "juedou",
			isCard: true,
			storage: {
				nowuxie: true,
				jlsg_huchi: true,
			},
		},
		filterCard: () => false,
		selectCard: -1,
		group: ["jlsg_huchi_damage", "jlsg_huchi_extra"],
		subSkill: {
			damage: {
				trigger: {
					global: "damageEnd",
				},
				filter(event, player) {
					if (event.card?.name !== "juedou" || !event.card.storage?.["jlsg_huchi"]) {
						return false;
					}
					const names = ["juedou", "useCard"];
					for (const i in names) {
						const name = names[i];
						const evt = event.getParent(Number(i) + 1);
						if (evt.name !== name || evt.player !== player) {
							return false;
						}
					}
					return true;
				},
				silent: true,
				async content(event, trigger, player) {
					await trigger.player.draw({ num: 3 });
				},
			},
			extra: {
				trigger: {
					player: "useCardAfter",
					global: "dying",
				},
				filter(event, player) {
					if (event.name == "useCard") {
						return event.card.name === "juedou" && event.skill == "jlsg_huchi" && game.getGlobalHistory("changeHp", e => e.getParent().name === "damage" && e.getParent().card === event.card).length === 0;
					}
					const evt = event.reason;
					return evt?.card?.name === "juedou" && evt.card.storage?.["jlsg_huchi"];
				},
				silent: true,
				async content(event, trigger, player) {
					player.tempBanSkill("jlsg_huchi", ["phaseUseAfter", "phaseBeginStart", "phaseAfter"]);
				},
			},
		},
	},
	jlsg_xiejia: {
		intro: {
			content: "你使用的【杀】、【决斗】对其他角色造成的伤害+#",
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			source: "damageBegin1",
		},
		filter(event, player) {
			if (!player.hasEmptySlot(2)) {
				return false;
			}
			return event.card && (event.card.name == "sha" || event.card.name == "juedou") && event.notLink();
		},
		forced: true,
		async content(event, trigger, player) {
			trigger.num += player.getStorage(event.name, 1);
		},
		group: "jlsg_xiejia_lose",
		subSkill: {
			lose: {
				audio: "jlsg_xiejia",
				trigger: {
					player: "loseAfter",
					global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				forced: true,
				filter(event, player) {
					const evt = event.getl(player);
					return evt && evt.es && evt.es.some(c => get.subtype(c) == "equip2");
				},
				async content(event, trigger, player) {
					let num = player.getStorage("jlsg_xiejia", 1);
					player.setStorage("jlsg_xiejia", ++num, true);
				},
			},
		},
		ai: {
			damageBonus: true,
			skillTagFilter(player) {
				return player.hasEmptySlot(2);
			},
		},
	},
	jlsg_wangyue: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["loseAfter", "loseAsyncAfter", "loseHpAfter", "loseMaxHpAfter"],
		},
		getIndex(event, player) {
			const name = event.name == "loseAsync" ? "lose" : event.name;
			if (name == "lose") {
				return game
					.filterPlayer(current => {
						return event.getl(current) && event.getl(current).cards2.length;
					})
					.sortBySeat(_status.currentPhase);
			}
			return [event.player];
		},
		filter(event, player, triggername, target) {
			if (!get.info("jlsg_wangyue")?.trigger.global?.includes(triggername)) {
				return false;
			}
			const name = event.name == "loseAsync" ? "lose" : event.name;
			if (player.hasStorage("jlsg_wangyue_used", name)) {
				return false;
			} else if (!game.hasPlayer(current => current != target)) {
				return false;
			}
			if (name == "lose") {
				return event.type == "discard";
			} else if (name == "loseHp") {
				return game.hasPlayer(current => current.isDamaged() && current !== target);
			}
			return true;
		},
		async cost(event, trigger, player) {
			let prompt = `望月:令一名角色`,
				num = trigger.num;
			const name = trigger.name == "loseAsync" ? "lose" : trigger.name;
			if (name == "lose") {
				num = trigger.getl(event.indexedData).cards2.length;
				prompt += `摸${num}张牌`;
			} else if (name == "loseHp") {
				prompt += `回复${trigger.num}点体力`;
			} else {
				prompt += `加${trigger.num}点体力上限`;
			}
			event.result = await player
				.chooseTarget(prompt)
				.set("filterTarget", (_, player, target) => target != get.event().source)
				.set("ai", target => {
					const player = get.player(),
						{ key, num } = get.event();
					if (key == "lose") {
						return lib.jlsg.ai.aiAidScore(player, target, "draw", num);
					} else if (key == "loseHp") {
						return lib.jlsg.ai.aiAidScore(player, target, "recover", num);
					}
					return lib.jlsg.ai.aiAttitude(player, target) * 3 + (target.isDamaged() ? 1 : 0);
				})
				.set("key", name)
				.set("num", num)
				.set("source", event.indexedData)
				.forResult();
			if (event.result?.bool) {
				event.result.cost_data = { name, num };
			}
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cost_data: { name, num },
			} = event;
			player.addTempSkill("jlsg_wangyue_used");
			player.storage.jlsg_wangyue_used.add(name);
			player.markSkill("jlsg_wangyue_used");
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			if (name == "lose") {
				await target.draw(num, player);
			} else if (name == "loseHp") {
				await target.recover(num, player);
			} else {
				await target.gainMaxHp(num);
			}
		},
		subSkill: {
			used: {
				charlotte: true,
				init(player, skill) {
					player.setStorage(skill, [], true);
				},
				onremove: true,
				mark: true,
				intro: {
					content(storage, player) {
						let str = "本回合已因：",
							reasons = [];
						for (let name of storage) {
							if (name == "lose") {
								reasons.add("弃牌");
							} else if (name == "loseHp") {
								reasons.add("失去体力");
							} else {
								reasons.add("失去体力上限");
							}
						}
						str += reasons.join("、") + "发动";
						return str;
					},
				},
			},
		},
	},
	jlsg_luoyan: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget(_, player, target) {
						return !target.hasSkill("jlsg_luoyan_debuff");
					},
					ai(target) {
						return lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt");
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.3);
			}
			const lastTarget = player.storage[event.name];
			if (lastTarget?.hasSkill("jlsg_luoyan_debuff")) {
				lastTarget.removeSkill("jlsg_luoyan_debuff");
			}
			target.addSkill("jlsg_luoyan_debuff");
			player.setStorage(event.name, target, true);
		},
		subSkill: {
			debuff: {
				charlotte: true,
				mark: true,
				intro: {
					name: "落雁",
					content: "出牌阶段内使用第一/二/三张牌后，随机弃置一张牌/失去1点体力/减1点体力上限",
				},
				mod: {
					aiOrder(player, card, num) {
						let evt = get.event().getParent("phaseUse");
						if (evt.name == "phaseUse" && evt.player == player) {
							let cnt = player.getHistory("useCard", e => e.getParent("phaseUse") == evt).length;
							if (cnt == 1 || (cnt == 2 && !player.isDamaged())) {
								return num - 10;
							}
						}
					},
				},
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					let evt = event.getParent("phaseUse");
					if (evt.name != "phaseUse" || evt.player != player) {
						return false;
					}
					let evts = player.getHistory("useCard", e => e.getParent("phaseUse") == evt);
					return evts.length <= 3;
				},
				silent: true,
				async content(event, trigger, player) {
					player.popup("jlsg_luoyan");
					let evt = trigger.getParent("phaseUse");
					let cnt = player.getHistory("useCard", e => e.getParent("phaseUse") == evt).length;
					switch (cnt) {
						case 1:
							await player.randomDiscard(1);
							break;
						case 2:
							await player.loseHp(1);
							break;
						case 3:
							await player.loseMaxHp(1);
							break;
					}
				},
				ai: {
					nokeep: true,
				},
			},
		},
	},
	jlsg_jieying: {
		audio: "ext:极略/audio/skill:2",
		marktext: "营",
		intro: {
			name: "劫营",
			name2: "劫营",
			content: "mark",
		},
		trigger: {
			player: "phaseBegin",
		},
		filter(event, player) {
			return game.filterPlayer(p => p != player && !p.countMark("jlsg_jieying")).length;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2("jlsg_jieying"))
				.set("filterTarget", (_, player, target) => target != player && !target.hasMark("jlsg_jieying"))
				.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt"))
				.forResult();
		},
		async content(event, trigger, player) {
			event.targets[0].addMark(event.name, 3);
			player.addExpose(3);
		},
		group: "jlsg_jieying_effect",
		subSkill: {
			effect: {
				sourceSkill: "jlsg_jieying",
				audio: "jlsg_jieying",
				locked: false,
				firstDo: true,
				trigger: {
					global: ["drawBefore", "recoverBefore", "gainMaxHpBefore", "phaseBefore", "changeSkillsBefore"],
				},
				filter(event, player) {
					if (!event.player.countMark("jlsg_jieying")) {
						return false;
					}
					if (event.player == player) {
						return false;
					}
					if (event.name == "draw") {
						return event.num > 1;
					}
					if (event.name == "phase") {
						return event.skill;
					}
					if (event.name == "changeSkills") {
						return event.addSkill.length && player.hasSkill("jlsg_jieying");
					}
					return true;
				},
				forced: true,
				logTarget: "player",
				async content(event, trigger, player) {
					if (trigger.name != "changeSkills") {
						if (trigger.name == "recover") {
							const next = game.createEvent("jlsg_jieying_afterCheck", false, event);
							next.player = trigger.player;
							event.next.remove(next);
							trigger.after.add(next);
							next.setContent(async function (event, trigger, player) {
								if (player.hp < 1 && !player.nodying) {
									await player.dying();
								}
							});
						}
						trigger.player.removeMark("jlsg_jieying");
						trigger.player = player;
					} else {
						let changed = trigger.addSkill;
						trigger.addSkill = [];
						trigger.player.removeMark("jlsg_jieying");
						await player.addSkills(changed);
					}
				},
			},
		},
		ai: {
			threaten: 6,
		},
	},
	jlsg_jinlong: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		mod: {
			globalFrom(from, to, distance) {
				const num =
					distance +
					from
						.getExpansions("jlsg_jinlong")
						.map(c => {
							let d = get.info(c).distance;
							return d && d.globalFrom;
						})
						.reduce((a, b) => a + (b ? b : 0), 0);
				return num;
			},
			globalTo(from, to, distance) {
				const num =
					distance +
					to
						.getExpansions("jlsg_jinlong")
						.map(c => {
							let d = get.info(c).distance;
							return d && d.globalTo;
						})
						.reduce((a, b) => a + (b ? b : 0), 0);
				return num;
			},
		},
		trigger: {
			player: ["gainAfter", "enterGame"],
			global: ["loseAfter", "cardsDiscardAfter", "loseAsyncAfter", "equipAfter", "phaseBefore"],
		},
		filter(event, player, name) {
			if (name === "phaseBefore" || name === "enterGame") {
				return event.name != "phase" || game.phaseNumber == 0;
			}
			if (event.getg && event.getg?.(player)) {
				if (event.getg(player).some(c => get.type(c) == "equip" && get.position(c) === "h")) {
					return true;
				}
			}
			const evt = event.getParent().relatedEvent,
				judge = [];
			if (evt?.name === "judge") {
				const cards = event.cards.filter(card => {
					if (card.willBeDestroyed("discardPile", get.owner(card), event)) {
						return false;
					}
					return get.position(card, true) === "d" && get.type(card) == "equip";
				});
				judge.addArray(cards);
			}
			return event.getd().some(card => {
				if (card.willBeDestroyed("discardPile", get.owner(card), event)) {
					return false;
				} else if (judge.includes(card)) {
					return false;
				}
				return get.position(card, true) == "d" && get.type(card) == "equip";
			});
		},
		forced: true,
		async content(event, trigger, player) {
			let cards = [],
				gain = [];
			if (["phaseBefore", "enterGame"].includes(event.triggername)) {
				for (let i = 0; i < game.players.length; i++) {
					let card = get.cardPile2(cardx => get.type(cardx) == "equip" && !cards.includes(cardx));
					if (card) {
						cards.push(card);
					}
				}
				if (cards.length) {
					game.log(player, "将", cards, "置于了武将牌上");
					const next = player.addToExpansion(cards, "gain2", "log");
					next.gaintag.add(event.name);
					await next;
				}
			} else {
				const nexts = [];
				if (trigger.getg && trigger.getg(player)) {
					const cardsx = trigger.getg(player).filter(c => get.type(c) == "equip" && get.position(c) === "h");
					if (cardsx.length) {
						gain.addArray(cardsx);
						const next = player.addToExpansion(gain, "give", "log");
						next.gaintag.add(event.name);
						nexts.push(next);
					}
				}
				const evt = trigger.getParent().relatedEvent,
					judge = [];
				if (evt?.name === "judge") {
					const cardsx = trigger.cards.filter(card => {
						if (card.willBeDestroyed("discardPile", get.owner(card), event)) {
							return false;
						}
						return get.position(card, true) === "d" && get.type(card) == "equip";
					});
					judge.addArray(cardsx);
				}
				const cardsx = trigger.getd().filter(card => {
					if (card.willBeDestroyed("discardPile", get.owner(card), event)) {
						return false;
					} else if (judge.includes(card)) {
						return false;
					}
					return get.position(card, true) == "d" && get.type(card) == "equip";
				});
				cards.addArray(cardsx);
				if (cards.length) {
					game.log(player, "将", cards, "置于了武将牌上");
					const next = player.addToExpansion(cards, "gain2", "log");
					next.gaintag.add(event.name);
					nexts.push(next);
				}
				cards.addArray(gain);
				if (nexts.length) {
					await Promise.all(nexts);
					await player.draw(1);
				}
			}
			cards = player.getExpansions(event.name);
			let skills = [];
			if (cards.map(c => c.name).includes("muniu")) {
				cards = cards.filter(c => c.name != "muniu");
				skills.push("jlsg_jinlong_muniu");
			}
			skills.addArray(get.skillsFromEquips(cards));
			player.addAdditionalSkill(event.name + "_check", skills);
			player.addAdditionalSkill(event.name, skills);
			player.removeAdditionalSkill(event.name + "_check");
		},
	},
	jlsg_jinlong_muniu: {
		equipSkill: true,
		enable: "phaseUse",
		filter(event, player) {
			return player.countCards("h");
		},
		check(card) {
			if (card.name == "wuxie") {
				return 15;
			}
			if (card.name == "du") {
				return 20;
			}
			const player = get.player();
			if (!player.needsToDiscard()) {
				return lib.jlsg.ai.aiSpendCardScore(card, player) + 10;
			}
			return lib.jlsg.ai.aiSpendCardScore(card, player) + 5;
		},
		usable: 1,
		delay: false,
		selectCard: 1,
		filterCard: true,
		discard: false,
		lose: false,
		prompt: "将一张手牌扣置于【木牛流马】下",
		async content(event, trigger, player) {
			let cards = event.cards;
			await player.$give(1, player, false);
			game.log(player, "将一张牌置于了【木牛流马】下");
			await player.loseToSpecial(event.cards, "jlsg_jinlong_muniu");
			player.addSkill("jlsg_jinlong_muniu_unmark");
			player.markSkill("jlsg_jinlong_muniu");
			await game.delayx();
			player.updateMarks();
		},
		marktext: "辎",
		intro: {
			mark(dialog, storage, player) {
				const cards = player.getCards("s", function (card) {
					return card.hasGaintag("jlsg_jinlong_muniu");
				});
				if (!cards.length) {
					return "共有零张牌";
				}
				if (player.isUnderControl(true)) {
					dialog.addAuto(cards);
				} else {
					return "共有" + get.cnNumber(cards.length) + "张牌";
				}
			},
			markcount(storage, player) {
				return player.countCards("s", function (card) {
					return card.hasGaintag("jlsg_jinlong_muniu");
				});
			},
			onunmark(storage, player) {
				const cards = player.getCards("s", function (card) {
					return card.hasGaintag("jlsg_jinlong_muniu");
				});
				if (cards.length) {
					player.loseToDiscardpile(cards);
				}
			},
		},
		mod: {
			aiOrder(player, card, num) {
				if (get.itemtype(card) == "card" && card.hasGaintag("jlsg_jinlong_muniu")) {
					return (
						num +
						(player.countCards("s", function (card) {
							return card.hasGaintag("jlsg_jinlong_muniu");
						}) > player.maxHp
							? 0.5
							: -0.5)
					);
				}
			},
		},
		subSkill: {
			unmark: {
				trigger: {
					player: "loseAfter",
				},
				filter(event, player) {
					if (!event.ss || !event.ss.length) {
						return false;
					}
					return !player.countCards("s", function (card) {
						return card.hasGaintag("jlsg_jinlong_muniu");
					});
				},
				charlotte: true,
				forced: true,
				silent: true,
				async content(event, trigger, player) {
					player.unmarkSkill("jlsg_jinlong_muniu");
					player.removeSkill("jlsg_jinlong_muniu_unmark");
				},
			},
		},
		ai: {
			order: 1,
			result: {
				player: 1,
			},
		},
	},
	jlsg_liegong: {
		audio: "ext:极略/audio/skill:2",
		locked: false,
		enable: "chooseToUse",
		viewAsFilter(player) {
			let cnt = player.storage.jlsg_liegong_used ?? 0;
			return player.countCards("h") && cnt < (player.isDamaged() ? 2 : 1);
		},
		viewAs: {
			name: "sha",
			nature: "fire",
			jlsg_liegong: true,
		},
		selectCard: [1, 4],
		complexCard: true,
		filterCard(card, player) {
			let suit = get.suit(card);
			for (let i = 0; i < ui.selected.cards.length; i++) {
				if (get.suit(ui.selected.cards[i], player) == suit) {
					return false;
				}
			}
			return true;
		},
		check(card) {
			return lib.jlsg.ai.aiSpendCardScore(card, get.player());
		},
		async precontent(event, trigger, player) {
			if (event.getParent().addCount !== false) {
				event.getParent().addCount = false;
			}
			player.setStorage("jlsg_liegong_used", (player.storage.jlsg_liegong_used || 0) + 1, true);
			player.addTempSkill("jlsg_liegong_used");
		},
		mod: {
			targetInRange(card, player) {
				if (card.jlsg_liegong) {
					return true;
				}
			},
			cardUsable(card, player) {
				if (card.jlsg_liegong) {
					return Infinity;
				}
			},
		},
		group: ["jlsg_liegong_effect"],
		subSkill: {
			used: {
				onremove: true,
				charlotte: true,
				sub: true,
			},
			effect: {
				sub: true,
				sourceSkill: "jlsg_liegong",
				silent: true,
				charlotte: true,
				trigger: {
					player: ["useCard", "useCardToAfter"],
					source: "damageSource",
				},
				filter(event, player, name) {
					if (event.card?.name != "sha" || !event.card?.jlsg_liegong || !event.card?.cards) {
						return false;
					}
					const cnt = event.card.cards.length;
					if (name == "useCard") {
						return cnt >= 1;
					} else if (name == "useCardToAfter") {
						return cnt >= 2 && !event.card.jlsg_liegong_effect;
					}
					let skills = event.player.getSkills(null, false, false).filter(skill => {
						let info = get.info(skill);
						return info && !get.is.empty(info) && !info.charlotte;
					});
					return cnt >= 4 && skills.length;
				},
				async content(event, trigger, player) {
					if (event.triggername == "useCard") {
						trigger.directHit.addArray(game.players);
						if (trigger.card.cards.length >= 3) {
							if (typeof trigger.baseDamage !== "number") {
								trigger.baseDamage = 1;
							}
							trigger.baseDamage++;
						}
					} else if (event.triggername == "useCardToAfter") {
						trigger.card.jlsg_liegong_effect = true;
						await player.draw(3);
					} else {
						let skill = trigger.player
							.getSkills(null, false, false)
							.filter(skill => {
								let info = get.info(skill);
								return info && !get.is.empty(info) && !info.charlotte;
							})
							.randomGet();
						await trigger.player.removeSkills(skill);
					}
				},
			},
		},
		ai: {
			fireDamage: true,
			directHit_ai: true,
		},
	},
	jlsg_xingwu: {
		unique: true,
		init2(player) {
			game.broadcastAll(player => {
				player.storage.jlsg_xingwu_mark ??= {};
				for (let i of game.filterPlayer()) {
					player.storage.jlsg_xingwu_mark[i.playerid] = i.countMark("jlsg_xingwu") || 0;
				}
			}, player);
		},
		marktext: "舞",
		intro: { content: "mark" },
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return player.hasCard(card => get.suit(card, player) == "heart", "h");
		},
		async cost(event, trigger, player) {
			let str;
			if (!trigger.player.hasMark("jlsg_xingwu")) {
				str = `星舞：是否弃置一张红桃，令${get.translation(trigger.player)}获得一枚“星舞”标记？`;
			} else {
				str = `星舞：是否弃置一张红桃，令${get.translation(trigger.player)}的一枚“星舞”标记移动给另一名角色或其再获得一枚“星舞”标记？`;
			}
			event.result = await player
				.chooseCardTarget({
					source: trigger.player,
					filterCard: (card, player) => get.suit(card, player) == "heart",
					filterTarget(card, player, target) {
						if (target == get.event().source) {
							return false;
						}
						return get.event().source.hasMark("jlsg_xingwu");
					},
					selectTarget() {
						if (!get.event().source.hasMark("jlsg_xingwu")) {
							return [0, 0];
						} else {
							return [0, 1];
						}
					},
					prompt: str,
					targetprompt: "获得标记",
					ai1(card) {
						const player = get.player(),
							source = get.event().source,
							att = lib.jlsg.ai.aiAttitude(player, source);
						// 友方获得标记收益稳定，只需避免弃掉高价值牌；敌方则按标记威胁决定是否投入
						return lib.jlsg.ai.aiSpendCardScore(card, player) + (att > 1 ? 2 : -source.countMark("jlsg_xingwu") * 2);
					},
					ai2(target) {
						const player = get.player(),
							source = get.event().source;
						if (lib.jlsg.ai.aiAttitude(player, source) > 1) {
							return 0;
						}
						return lib.jlsg.ai.aiAttitude(player, target) * 3 + (target.hp <= 2 ? 1 : 0);
					},
				})
				.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			event.skillstop = true;
			player.logSkill("jlsg_xingwu", trigger.player);
			await player.discard(event.cards);
			const { removeSkill, gainSkill } = get.info(event.name);
			if (event.targets) {
				trigger.player.line(event.targets[0]);
				trigger.player.removeMark("jlsg_xingwu", 1);
				await removeSkill(trigger.player);
				game.broadcastAll(
					(player, target) => {
						let id = target.playerid;
						player.storage.jlsg_xingwu_mark[id] ??= target.countMark("jlsg_xingwu");
						player.storage.jlsg_xingwu_mark[id]--;
					},
					player,
					trigger.player
				);
				event.targets[0].addMark("jlsg_xingwu", 1);
				await gainSkill(event.targets[0]);
				game.broadcastAll(
					(player, target) => {
						let id = target.playerid;
						player.storage.jlsg_xingwu_mark[id] ??= target.countMark("jlsg_xingwu");
						player.storage.jlsg_xingwu_mark[id]++;
					},
					player,
					event.targets[0]
				);
			} else {
				trigger.player.addMark("jlsg_xingwu", 1);
				await gainSkill(trigger.player);
				game.broadcastAll(
					(player, target) => {
						let id = target.playerid;
						player.storage.jlsg_xingwu_mark[id] ??= target.countMark("jlsg_xingwu");
						player.storage.jlsg_xingwu_mark[id]++;
					},
					player,
					trigger.player
				);
			}
			const result = await player
				.chooseBool(`是否令${get.translation(trigger.player)}重新获得【星舞】的技能？`, () => lib.jlsg.ai.aiAttitude(get.player(), get.event().source) > 1)
				.set("source", trigger.player)
				.forResult();
			if (result?.bool) {
				let skills = trigger.player.storage.jlsg_xingwu_skill;
				if (!skills) {
					return;
				}
				await trigger.player.removeSkills(skills);
				trigger.player.setStorage("jlsg_xingwu_skill", [], true);
				await gainSkill(trigger.player, true, skills.length);
			}
		},
		get skills() {
			let skills = {};
			for (let c of lib.jlsg.characterList) {
				if (c.indexOf("zuoci") != -1 || c.indexOf("xushao") != -1 || c.startsWith("jlsgsoul_sp_") || c.startsWith("jlsgsy_")) {
					continue;
				}
				if (!get.character(c) || !get.character(c).skills?.length) {
					continue;
				}
				let sex = get.character(c, 0);
				skills[sex] = skills[sex] || [];
				let skills2 = get.character(c).skills.filter(s => !lib.jlsg.skillDisabled(s));
				skills[sex].addArray(skills2);
			}
			delete this.skills;
			this.skills = skills;
			return skills;
		},
		async gainSkill(target, norecover, cnt = 1) {
			if (target.isDamaged() && !norecover) {
				await target.recover();
			}
			let targetSkills = target.getSkills(null, false, false);
			let skills = [];
			const info = get.info("jlsg_xingwu");
			for (let sex in info.skills) {
				if (sex === target.sex) {
					continue;
				}
				skills.addArray(info.skills[sex].filter(s => !targetSkills.includes(s)));
			}
			skills.removeArray(game.filterPlayer(null, undefined, true).reduce((list, current) => list.addArray(current.getSkills(null, false, false)), []));
			skills = skills.filter(skill => !lib.jlsg.skillDisabled(skill, target));
			skills = skills.randomGets(cnt);
			if (!skills.length) {
				return;
			}
			game.broadcastAll(
				(target, skills) => {
					target.storage.jlsg_xingwu_skill = target.storage.jlsg_xingwu_skill || [];
					target.storage.jlsg_xingwu_skill.addArray(skills);
				},
				target,
				skills
			);
			await target.addSkills(skills);
		},
		async removeSkill(target) {
			await target.loseHp();
			let skills = [];
			let targetSkills = target.getSkills(null, false, false);
			const skillsList = get.info("jlsg_xingwu").skills;
			for (let sex in skillsList) {
				if (sex !== target.sex) {
					continue;
				}
				skills.addArray(skillsList[sex].filter(s => targetSkills.includes(s)));
			}
			let skill = skills.randomGet();
			if (skill) {
				await target.removeSkills(skill);
			}
		},
		group: ["jlsg_xingwu_start", "jlsg_xingwu_effect"],
		subSkill: {
			start: {
				audio: "jlsg_xingwu",
				trigger: {
					global: "phaseBefore",
					player: "enterGame",
				},
				getIndex(event, player) {
					// X 为体力（非体力上限）；保底为 1，避免体力非正时 new Array 抛出异常
					const hp = Math.max(1, player.hp);
					const array = new Array(hp + 1).fill(hp + 1).map((v, i) => v - i);
					return array;
				},
				prompt(event, player, name, num) {
					let prompt = `是否发动<span class="yellowtext">星舞</span>？`;
					if (num <= Math.max(1, player.hp)) {
						prompt += `（可重复${num}次）`;
					}
					return prompt;
				},
				filter(event, player) {
					return event.name != "phase" || game.phaseNumber == 0;
				},
				check: () => true,
				logTarget(event, player) {
					return game.filterPlayer().sortBySeat(player);
				},
				async content(event, trigger, player) {
					game.filterPlayer()
						.sortBySeat(player)
						.forEach(p => {
							p.addMark("jlsg_xingwu", 1);
						});
				},
			},
			effect: {
				trigger: {
					player: ["useSkill", "logSkillBegin"],
				},
				filter(event, player) {
					let skill = event.sourceSkill || event.skill;
					if (skill != "jlsg_xingwu" || !event.targets?.length) {
						return false;
					}
					if (event.skillstop) {
						return false;
					}
					for (let i of event.targets) {
						let num = player.storage.jlsg_xingwu_mark[i.playerid];
						if (num != i.countMark("jlsg_xingwu")) {
							return true;
						}
					}
					return false;
				},
				charlotte: true,
				direct: true,
				async content(event, trigger, player) {
					for (let i = 0; i < trigger.targets.length; i++) {
						const target = trigger.targets[i],
							num = player.storage.jlsg_xingwu_mark[target.playerid];
						if (num == target.countMark("jlsg_xingwu")) {
							continue;
						} else if (target.countMark("jlsg_xingwu") > num) {
							while (player.storage.jlsg_xingwu_mark[target.playerid] < target.countMark("jlsg_xingwu")) {
								await get.info("jlsg_xingwu").gainSkill(target);
								player.storage.jlsg_xingwu_mark[target.playerid]++;
							}
						} else {
							while (player.storage.jlsg_xingwu_mark[target.playerid] > target.countMark("jlsg_xingwu")) {
								await get.info("jlsg_xingwu").removeSkill(target);
								player.storage.jlsg_xingwu_mark[target.playerid]--;
							}
						}
					}
				},
			},
		},
	},
	jlsg_chenyu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["phaseJieshuBegin", "damageEnd"],
		},
		forced: true,
		logTarget(event, player) {
			return game.filterPlayer(current => current != player).sortBySeat(_status.currentPhase);
		},
		async content(event, trigger, player) {
			const lose_list = [];
			for (let target of event.targets) {
				let gainableCards = target.getGainableCards(player, "h", card => get.suit(card) == "heart");
				if (gainableCards.length) {
					lose_list.push([target, gainableCards]);
				}
			}
			if (lose_list.length) {
				await game
					.loseAsync({
						player,
						cards: lose_list.flatMap(([target, cards]) => cards),
						lose_list,
						animate: "give",
						visible: true,
					})
					.setContent(lib.jlsg.gaincardToOne);
			} else {
				await game.delayx();
			}
		},
	},
	jlsg_tiangong: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseBefore",
			player: ["enterGame", "phaseBegin", "phaseEnd"],
		},
		getIndex(event) {
			if (event.name == "phase" && game.phaseNumber == 0) {
				return 2;
			}
			return 1;
		},
		filter(event, player, triggerName) {
			return (triggerName != "phaseBefore" || game.phaseNumber == 0) && game.hasPlayer(p => p.getSkills(null, false, false).filter(s => s.startsWith("jlsg_tiangong_jiguan_")).length < 7);
		},
		check(event, player) {
			return true;
		},
		async content(event, trigger, player) {
			const skillCnt = _status.jlsg_tiangong_jiguanCount || 0;
			_status.jlsg_tiangong_jiguanCount = skillCnt + 1;
			game.broadcast(function (cnt) {
				_status.jlsg_tiangong_jiguanCount = cnt;
			}, _status.jlsg_tiangong_jiguanCount);
			const skill = {
				audio: "jlsg_tiangong",
				forced: true,
				name: `jlsg_tiangong_jiguan_${skillCnt}`,
				filter(event, player) {
					if (this.extraFilter && !this.extraFilter(event, player)) {
						return false;
					}
					return this.targetFilter(player).length;
				},
				logTarget(event, player) {
					return this.targetFilter(player).sortBySeat();
				},
				async content(event, trigger, player) {
					for (let target of event.targets) {
						const next = game.createEvent("jlsg_tiangong_jiguan_event", false).set("player", player).set("target", target).setContent(lib.skill[event.name].effect);
						await next;
					}
				},
			};
			const triggersList = get.info(event.name).triggerList;
			let choices = triggersList.randomGets(3).map(s => s.replace(`每回合限X次(X: 1-3)`, `每回合限${Math.floor(event.getRand() * 3) + 1}次`));
			const chooseTrigger = await player
				.chooseControlList("请选择机关技能的发动时机", choices)
				.set("ai", (event, player) => {
					const list = get.event().choiceList || [],
						info = get.info("jlsg_tiangong");
					let index = 0,
						value = -Infinity;
					for (let i = 0; i < list.length; i++) {
						const score = info.getTriggerValue(list[i], player);
						if (score > value) {
							index = i;
							value = score;
						}
					}
					return index;
				})
				.forResult();
			if (chooseTrigger.control == "cancel2") {
				return;
			}
			let choice = choices[chooseTrigger.index];
			let skillInfo = "锁定技，" + choice;
			const bool = get.info(event.name).triggerTransform(choice, skill);
			if (bool === false) {
				console.error("jlsg_tiangong description not found", choice);
				return;
			}
			const triggerName = choice;
			choices = Object.keys(get.info("jlsg_tiangong").targetFilters);
			// safe guard
			if (!game.hasPlayer(p => p.hasSex("male"))) {
				choices.remove("所有男性角色");
			}
			if (!game.hasPlayer(p => p.hasSex("female"))) {
				choices.remove("所有女性角色");
			}
			for (let group of lib.group) {
				if (!game.hasPlayer(p => p.group == group)) {
					choices.remove(`所有${lib.translate[group]}势力角色`);
				}
			}
			const targetFilters = choices.randomGets(3);
			// increae chance
			if (!targetFilters.includes("你") && Math.random() < 0.3) {
				targetFilters[2] = "你";
				targetFilters.randomSort();
			} else if (!targetFilters.includes("所有其他角色") && Math.random() < 0.3) {
				targetFilters[2] = "所有其他角色";
				targetFilters.randomSort();
			}
			const chooseTargetFilter = await player
				.chooseControlList(`###请选择机关技能的作用目标###${skillInfo}...`, targetFilters, true)
				.set("ai", (event, player) => {
					const list = get.event().choiceList || [],
						info = get.info("jlsg_tiangong");
					let index = 0,
						value = -Infinity;
					for (let i = 0; i < list.length; i++) {
						const score = info.getTargetFilterValue(list[i], player);
						if (score > value) {
							index = i;
							value = score;
						}
					}
					return index;
				})
				.forResult();
			if (chooseTargetFilter.control == "cancel2") {
				return;
			}
			choice = targetFilters[chooseTargetFilter.index];
			skillInfo += choice;
			const filterName = choice;
			skill.targetFilter = get.info("jlsg_tiangong").targetFilters[choice];
			if (!skill.targetFilter) {
				console.error("jlsg_tiangong description not found", choice);
				return;
			}
			choices = Object.keys(get.info("jlsg_tiangong").effects);
			if (skillInfo.includes("所有")) {
				choices = choices.filter(c => !get.info("jlsg_tiangong").effects[c].multi);
			}
			const effects = choices.randomGets(3);
			const chooseEffect = await player
				.chooseControlList(`###请选择机关技能的作用效果###${skillInfo}...`, effects, true)
				.set("ai", (event, player) => {
					const { choiceList: list = [], filterName } = get.event(),
						info = get.info("jlsg_tiangong");
					let index = 0,
						value = -Infinity;
					for (let i = 0; i < list.length; i++) {
						const score = info.getEffectValue(list[i], player, filterName);
						if (score > value) {
							index = i;
							value = score;
						}
					}
					return index;
				})
				.set("filterName", filterName)
				.forResult();
			if (chooseEffect.control == "cancel2") {
				return;
			}
			choice = effects[chooseEffect.index];
			skillInfo += choice + "。";
			const { content, positive, groupType = null } = get.info("jlsg_tiangong").effects[choice];
			if (!content) {
				console.error("jlsg_tiangong description not found", content);
				return;
			}
			skill.effect = content;
			skill.positive = positive;
			if (groupType) {
				skill.groupType = groupType;
			}
			const list = game.filterPlayer().reduce((arr, current) => {
				arr.addArray(
					current
						.getSkills(null, false, false)
						.filter(s => s.startsWith("jlsg_tiangong_jiguan_"))
						.map(s => lib.translate[s])
				);
				return arr.unique();
			}, []);
			const translate = get
				.info("jlsg_tiangong")
				.skillName.filter(i => !list.includes(i))
				.randomGet();
			game.broadcastAll(
				function (skill, name, translate, info) {
					lib.skill[name] = skill;
					lib.translate[name] = translate;
					lib.translate[name + "_info"] = info;
				},
				skill,
				skill.name,
				translate,
				skillInfo
			);
			const chooseTarget = await player
				.chooseTarget(`###请选择获得机关${lib.translate[skill.name]}技能的角色###${skillInfo}`, (_, player, target) => target.getSkills(null, false, false).filter(s => s.startsWith("jlsg_tiangong_jiguan_")).length < 7, true)
				.set("ai", target => {
					const info = get.info("jlsg_tiangong"),
						{ player, infox } = get.event();
					return info.getHolderValue(target, player, infox);
				})
				.set("infox", { effect: choice, filter: filterName, trigger: triggerName })
				.forResult();
			if (!chooseTarget?.bool || !chooseTarget?.targets?.length) {
				return;
			}
			player.line(chooseTarget.targets[0]);
			await chooseTarget.targets[0].addSkills(skill.name);
		},
		/**
		 * AI：评估机关技能各发动时机的期望收益。
		 * 效果要等机关技能创建完毕才确定，所以时机本身以「可靠性」为主：
		 * 自身阶段类时机每回合必定触发，使用牌类时机取决于手牌，受击类时机取决于对手。
		 * 再按体力、手牌与残局程度修正，避免残血时仍选择纯进攻时机。
		 */
		getTriggerValue(desc, player) {
			let name = desc,
				cnt = 1;
			const match = desc.match(/每回合限(\d+)次，(.*)/);
			if (match) {
				cnt = parseInt(match[1]);
				name = match[2];
			}
			name = name.replace(/，$/, "");
			const table = {
				准备阶段: 8,
				判定阶段开始时: 6.5,
				摸牌阶段开始时: 8,
				出牌阶段开始时: 9,
				出牌阶段结束时: 7.5,
				弃牌阶段开始时: 6.5,
				弃牌阶段结束时: 6.5,
				结束阶段: 8,
				当你的判定牌生效后: 3.5,
				当你获得牌后: 9,
				当你使用基本牌后: 8,
				当你使用锦囊牌后: 7.5,
				当你使用装备牌后: 3.5,
				当你使用红色牌后: 7,
				当你使用黑色牌后: 7,
				当你成为非延时锦囊牌的目标后: 3.5,
				当你失去装备区里的牌后: 2.5,
				"当你成为【杀】的目标时": 5,
				"当你成为【杀】的目标后": 5,
				"当你使用或打出【杀】时": 6,
				"当你使用或打出【闪】时": 6,
				当你造成伤害时: 3.5,
				当你造成伤害后: 3.5,
				当你受到伤害时: 5.5,
				当你受到伤害后: 5,
				当你回复体力或加体力上限后: 3,
				当你失去体力或减体力上限后: 3,
				当你进入濒死状态时: 2.5,
				当你脱离濒死状态后: 2.5,
				当你获得技能后: 4,
				当你失去技能后: 3,
				"当你横置/重置/翻面后": 2,
			};
			if (typeof table[name] != "number") {
				return 0;
			}
			// 每回合限X次：可触发次数越多，长期收益越高
			let value = table[name] + (cnt - 1) * 0.6;
			const defensive = ["当你受到伤害时", "当你受到伤害后", "当你成为【杀】的目标时", "当你成为【杀】的目标后", "当你进入濒死状态时", "当你脱离濒死状态后", "当你失去体力或减体力上限后"];
			const gainCard = ["摸牌阶段开始时", "当你获得牌后"];
			const useCard = ["当你使用基本牌后", "当你使用锦囊牌后", "当你使用红色牌后", "当你使用黑色牌后", "当你使用装备牌后", "当你使用或打出【杀】时", "当你使用或打出【闪】时"];
			if (defensive.includes(name)) {
				if (player.hp <= 1) {
					value += 2.5;
				} else if (player.isDamaged()) {
					value += 1.2;
				}
				// 残局缺少翻盘手段时，防守型时机更值得投资
				if (game.players.length <= 3) {
					value += 0.8;
				}
			}
			if (gainCard.includes(name)) {
				if (player.countCards("h") <= 1) {
					value += 1.5;
				} else if (player.countCards("h") >= 4) {
					value -= 0.5;
				}
			}
			if (useCard.includes(name) && !player.countCards("h")) {
				value -= 2;
			}
			// 连招：【天工】授予机关技能时会令角色获得技能，可立即触发「获得技能后」
			if (name == "当你获得技能后") {
				value += 2.5;
			}
			// 连招：【玲珑】消耗技能会触发「失去技能后」，两者可循环配合
			if (name == "当你失去技能后" && player.hasSkill("jlsg_linglong")) {
				value += 2;
			}
			return value;
		},
		/**
		 * AI：评估机关技能作用目标集合的价值。
		 * 此时效果尚未确定，因此只衡量集合本身的倾向：
		 * 优先选择「自己/友方」为主的目标集合，随机集合按期望折扣。
		 */
		getTargetFilterValue(desc, player) {
			const info = get.info("jlsg_tiangong");
			const filter = info.targetFilters[desc];
			if (!filter) {
				return -100;
			}
			let best = -100;
			for (const holder of game.filterPlayer(current => info.countMachineSkills(current) < 7)) {
				const targets = filter(holder) || [];
				if (!targets.length) {
					continue;
				}
				let value = 0,
					allFriend = true,
					allEnemy = true;
				for (const target of targets) {
					const sign = get.sgn(get.attitude(player, target));
					value += target == player ? 1.8 : sign;
					if (sign <= 0) {
						allFriend = false;
					}
					if (sign >= 0) {
						allEnemy = false;
					}
				}
				// 目标倾向越单一，后续越容易配合受益类或伤害类效果
				if (allFriend) {
					value += 0.5;
				} else if (allEnemy) {
					value += 0.4;
				}
				// 随机集合不可控，按期望打折
				if (desc.startsWith("随机")) {
					value *= 0.6;
				}
				// 机关技能的持有者本身也会因此获得一个技能
				value += holder == player ? 1.2 : get.sgn(get.attitude(player, holder)) * 0.8;
				if (value > best) {
					best = value;
				}
			}
			return best;
		},
		/**
		 * AI：评估机关技能具体效果的价值。
		 * 以效果自带的 positive 为基础，再排除两类不可接受的选择：
		 * 令自己不可控地失去技能（可能丢掉【天工】/【玲珑】），以及令自己或友方进入濒死。
		 */
		getEffectValue(desc, player, filterKey = "你") {
			const info = get.info("jlsg_tiangong");
			const effect = info.effects[desc];
			if (!effect || typeof effect.positive != "function") {
				return 0;
			}
			const filter = info.targetFilters[filterKey] || info.targetFilters["你"];
			const targets = filter(player) || [];
			if (!targets.length) {
				return -100;
			}
			let value = effect.positive(targets, player, player);
			if (typeof value != "number" || !isFinite(value)) {
				value = 0;
			}
			// 归一化，避免个别效果数值尺度过大压过风险判断
			value = Math.max(-12, Math.min(12, value));
			const friends = targets.filter(target => target == player || get.attitude(player, target) > 0);
			if (desc == "随机失去一个技能") {
				// 自己失去的技能不可控，等同于赌博，直接放弃
				if (targets.includes(player)) {
					return -50;
				}
				value -= friends.length * 3;
			}
			const damage = {
				受到1点伤害: 1,
				受到1点火焰伤害: 1,
				受到1点雷电伤害: 1,
				失去1点体力: 1,
				失去2点体力: 2,
				失去1点体力然后摸五张牌: 1,
			}[desc];
			if (damage) {
				for (const target of friends) {
					if (target.hp <= damage) {
						return -50;
					}
					value -= damage;
				}
			}
			if (desc == "减1点体力上限") {
				for (const target of friends) {
					if (target.maxHp <= 1) {
						return -50;
					}
					value -= 1;
				}
			}
			if (targets.includes(player)) {
				// 手牌或体力吃紧时，补充资源的选项更优先
				if (desc.includes("摸") && player.countCards("h") <= 1) {
					value += 1.5;
				}
				if (desc.includes("回复") && player.isDamaged()) {
					value += 1.5;
				}
			}
			return value;
		},
		/**
		 * AI：评估机关技能的授予对象。
		 * 机关技能是永久增益，也是【玲珑】唯一的消耗资源，因此优先留给自己；
		 * 交给敌方会因为目标集合为空或效果重复而收益失控，需要额外扣分。
		 */
		getHolderValue(target, player, info) {
			const skillInfo = get.info("jlsg_tiangong");
			const filter = skillInfo.targetFilters[info.filter] || skillInfo.targetFilters["你"];
			const effect = skillInfo.effects[info.effect];
			if (!filter || !effect) {
				return 0;
			}
			const targets = filter(target) || [];
			// 目标集合为空时机关技能永远无法发动，等同于空放
			if (!targets.length) {
				return -20;
			}
			let value = 0;
			if (typeof effect.positive == "function") {
				value = effect.positive(targets, target, player);
				if (typeof value != "number" || !isFinite(value)) {
					value = 0;
				}
				value = Math.max(-12, Math.min(12, value));
			}
			if (target == player) {
				value += 2.5;
				// 机关技能是【玲珑】的消耗品，数量过少时更该留给自己
				if (skillInfo.countMachineSkills(target) < 3) {
					value += 1;
				}
			} else {
				value += get.sgn(get.attitude(player, target)) * 1.5;
			}
			// 连招：机关技能的被授予者会获得技能，可立即触发「获得技能后」
			if (info.trigger && info.trigger.includes("获得技能后")) {
				value += 2;
			}
			// 接近七个上限时继续叠加会挤占后续【天工】的授予空间
			if (skillInfo.countMachineSkills(target) >= 6) {
				value -= 0.5;
			}
			return value;
		},
		countMachineSkills(player) {
			return player.getSkills(null, false, false).filter(s => s.startsWith("jlsg_tiangong_jiguan_")).length;
		},
		get skillName() {
			let Heaven = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"],
				Earth = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"],
				result = [];
			for (let i of Heaven) {
				for (let j of Earth) {
					result.add(i + j);
				}
			}
			delete this.skillName;
			this.skillName = result;
			return result;
		},
		triggerList: ["准备阶段，", "判定阶段开始时，", "摸牌阶段开始时，", "出牌阶段开始时，", "出牌阶段结束时，", "弃牌阶段开始时，", "弃牌阶段结束时，", "结束阶段，", "每回合限X次(X: 1-3)，当你的判定牌生效后，", "每回合限X次(X: 1-3)，当你获得牌后，", "每回合限X次(X: 1-3)，当你使用基本牌后，", "每回合限X次(X: 1-3)，当你使用锦囊牌后，", "每回合限X次(X: 1-3)，当你使用装备牌后，", "每回合限X次(X: 1-3)，当你使用红色牌后，", "每回合限X次(X: 1-3)，当你使用黑色牌后，", "每回合限X次(X: 1-3)，当你成为非延时锦囊牌的目标后，", "每回合限X次(X: 1-3)，当你失去装备区里的牌后，", "每回合限X次(X: 1-3)，当你成为【杀】的目标时，", "每回合限X次(X: 1-3)，当你成为【杀】的目标后，", "每回合限X次(X: 1-3)，当你使用或打出【杀】时，", "每回合限X次(X: 1-3)，当你使用或打出【闪】时，", "每回合限X次(X: 1-3)，当你造成伤害时，", "每回合限X次(X: 1-3)，当你造成伤害后，", "每回合限X次(X: 1-3)，当你受到伤害时，", "每回合限X次(X: 1-3)，当你受到伤害后，", "每回合限X次(X: 1-3)，当你回复体力或加体力上限后，", "每回合限X次(X: 1-3)，当你失去体力或减体力上限后，", "每回合限X次(X: 1-3)，当你进入濒死状态时，", "每回合限X次(X: 1-3)，当你脱离濒死状态后，", "每回合限X次(X: 1-3)，当你获得技能后，", "每回合限X次(X: 1-3)，当你失去技能后，", "每回合限X次(X: 1-3)，当你横置/重置/翻面后，"],
		triggerTransform(choice, skill) {
			const match = choice.match(/每回合限(\d+)次，(.*)/);
			if (match) {
				skill.cnt = parseInt(match[1]);
				choice = match[2];
			}
			switch (choice) {
				case "准备阶段，":
					skill.trigger = { player: "phaseZhunbeiBegin" };
					break;
				case "判定阶段开始时，":
					skill.trigger = { player: "phaseJudgeBegin" };
					break;
				case "摸牌阶段开始时，":
					skill.trigger = { player: "phaseDrawBegin" };
					break;
				case "出牌阶段开始时，":
					skill.trigger = { player: "phaseUseBegin" };
					break;
				case "出牌阶段结束时，":
					skill.trigger = { player: "phaseUseEnd" };
					break;
				case "弃牌阶段开始时，":
					skill.trigger = { player: "phaseDiscardBegin" };
					break;
				case "弃牌阶段结束时，":
					skill.trigger = { player: "phaseDiscardEnd" };
					break;
				case "结束阶段，":
					skill.trigger = { player: "phaseJieshuBegin" };
					break;
				case "当你的判定牌生效后，":
					skill.trigger = { player: "judgeEnd" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你获得牌后，":
					skill.trigger = {
						player: "gainAfter",
						global: "loseAsyncAfter",
					};
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.getg && event.getg(player).length > 0;
					};
					break;
				case "当你使用基本牌后，":
					skill.trigger = { player: "useCardAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && get.type(event.card) == "basic";
					};
					break;
				case "当你使用锦囊牌后，":
					skill.trigger = { player: "useCardAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && get.type2(event.card) == "trick";
					};
					break;
				case "当你使用装备牌后，":
					skill.trigger = { player: "useCardAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && get.type(event.card) == "equip";
					};
					break;
				case "当你使用红色牌后，":
					skill.trigger = { player: "useCardAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && get.color(event.card) == "red";
					};
					break;
				case "当你使用黑色牌后，":
					skill.trigger = { player: "useCardAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && get.color(event.card) == "black";
					};
					break;
				case "当你成为非延时锦囊牌的目标后，":
					skill.trigger = { target: "useCardToTargeted" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && get.type(event.card) == "trick";
					};
					break;
				case "当你失去装备区里的牌后，":
					skill.trigger = {
						player: "loseAfter",
						global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
					};
					skill.extraFilter = function (event, player) {
						if (player.getHistory("useSkill", e => e.skill == this.name).length >= this.cnt) {
							return false;
						}
						const evt = event.getl(player);
						return evt && evt.player == player && evt.es && evt.es.length > 0;
					};
					break;
				case "当你成为【杀】的目标时，":
					skill.trigger = { target: "useCardToTarget" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.card.name == "sha";
					};
					break;
				case "当你成为【杀】的目标后，":
					skill.trigger = { target: "useCardToTargeted" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.card.name == "sha";
					};
					break;
				case "当你使用或打出【杀】时，":
					skill.trigger = { player: ["useCard", "respond"] };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.card.name == "sha";
					};
					break;
				case "当你使用或打出【闪】时，":
					skill.trigger = { player: ["useCard", "respond"] };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.card.name == "shan";
					};
					break;
				case "当你造成伤害时，":
					skill.trigger = { source: "damageBegin2" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你造成伤害后，":
					skill.trigger = { source: "damageSource" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你受到伤害时，":
					skill.trigger = { player: "damageBegin3" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你受到伤害后，":
					skill.trigger = { player: "damageEnd" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你回复体力或加体力上限后，":
					skill.trigger = { player: ["recoverEnd", "gainMaxHpEnd"] };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你失去体力或减体力上限后，":
					skill.trigger = { player: ["loseHpEnd", "loseMaxHpEnd"] };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你进入濒死状态时，":
					skill.trigger = { player: "dying" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你脱离濒死状态后，":
					skill.trigger = { player: "dyingAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				case "当你获得技能后，":
					skill.trigger = { player: "changeSkillsAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.addSkill.length;
					};
					break;
				case "当你失去技能后，":
					skill.trigger = { player: "changeSkillsAfter" };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt && event.removeSkill.length;
					};
					break;
				case "当你横置/重置/翻面后，":
					skill.trigger = { player: ["turnOverAfter", "linkAfter"] };
					skill.extraFilter = function (event, player) {
						return player.getHistory("useSkill", e => e.skill == this.name).length < this.cnt;
					};
					break;
				default:
					return false;
			}
			return true;
		},
		get targetFilters() {
			let result = {
				你: player => [player],
				所有角色: player => game.filterPlayer(),
				所有其他角色: player => game.filterPlayer(p => p != player),
				所有男性角色: player => game.filterPlayer(p => p.hasSex("male")),
				所有女性角色: player => game.filterPlayer(p => p.hasSex("female")),
				随机一名角色: player => game.filterPlayer().randomGets(1),
				随机两名角色: player => game.filterPlayer().randomGets(2),
				随机三名角色: player => game.filterPlayer().randomGets(3),
				体力上限最多的角色: player => {
					let v = Math.max(...game.filterPlayer().map(p => p.maxHp));
					return game.filterPlayer(p => p.maxHp == v);
				},
				体力上限最少的角色: player => {
					let v = Math.min(...game.filterPlayer().map(p => p.maxHp));
					return game.filterPlayer(p => p.maxHp == v);
				},
				体力最多的角色: player => {
					let v = Math.max(...game.filterPlayer().map(p => p.hp));
					return game.filterPlayer(p => p.hp == v);
				},
				体力最少的角色: player => {
					let v = Math.min(...game.filterPlayer().map(p => p.hp));
					return game.filterPlayer(p => p.hp == v);
				},
				随机一名未受伤的角色: player => game.filterPlayer(p => p.isHealthy()).randomGets(1),
				随机两名未受伤的角色: player => game.filterPlayer(p => p.isHealthy()).randomGets(2),
				所有未受伤的角色: player => game.filterPlayer(p => p.isHealthy()),
				随机一名已受伤的角色: player => game.filterPlayer(p => p.isDamaged()).randomGets(1),
				随机两名已受伤的角色: player => game.filterPlayer(p => p.isDamaged()).randomGets(2),
				所有已受伤的角色: player => game.filterPlayer(p => p.isDamaged()),
				手牌最多的角色: player => {
					let v = Math.max(...game.filterPlayer().map(p => p.countCards("h")));
					return game.filterPlayer(p => p.countCards("h") == v);
				},
				手牌最少的角色: player => {
					let v = Math.min(...game.filterPlayer().map(p => p.countCards("h")));
					return game.filterPlayer(p => p.countCards("h") == v);
				},
			};
			for (let group of lib.group) {
				result[`所有${lib.translate[group]}势力角色`] = player => game.filterPlayer(p => p.group == group);
			}
			delete this.targetFilters;
			this.targetFilters = result;
			return result;
		},
		get effects() {
			let result = {
				翻面: {
					content: async function (event, trigger, player) {
						await event.target.turnOver();
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => {
							let turnOver = current.isTurnedOver(),
								att = get.attitude(viewer, current);
							if (att > 0) {
								if (turnOver) {
									sum += 2;
								} else {
									sum -= 1;
								}
							} else {
								if (turnOver) {
									sum -= 1;
								} else {
									sum += 2;
								}
							}
							return sum;
						}, 0);
						return sumEff;
					},
				},
				"进行【闪电】判定": {
					content: async function (event, trigger, player) {
						await event.target.executeDelayCardEffect("shandian");
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.damageEffect(current, player, viewer, "thunder"), 0);
						return sumEff;
					},
				},
				"手牌上限+1": {
					content: async function (event, trigger, player) {
						await get.info("jlsg_tiangong_handcard").change(event.target);
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
				},
				"使用【杀】的次数上限+1": {
					content: async function (event, trigger, player) {
						await get.info("jlsg_tiangong_useSha").change(event.target);
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
				},
				随机失去一个技能: {
					content: async function (event, trigger, player) {
						let skill = event.target.getSkills(null, false, false).randomGet();
						if (skill) {
							await event.target.removeSkills(skill);
						}
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + -get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
				},
				"视为使用【南蛮入侵】": {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "nanman" }, true);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "nanman" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"视为使用【桃园结义】": {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "taoyuan" }, true);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "taoyuan" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"视为使用【五谷丰登】": {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "wugu" }, true);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "wugu" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"视为使用【无中生有】": {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "wuzhong" }, true);
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "wuzhong" }, player, viewer), 0);
						return sumEff;
					},
				},
				"视为使用【万箭齐发】": {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "wanjian" }, true);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "wanjian" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"视为使用【桃】": {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "tao" }, true);
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "tao" }, player, viewer), 0);
						return sumEff;
					},
				},
				"对所有其他角色使用【杀】": {
					content: async function (event, trigger, player) {
						await event.target.useCard(
							{ name: "sha" },
							game.filterPlayer(p => p != event.target)
						);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "sha" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"对所有其他角色使用火【杀】": {
					content: async function (event, trigger, player) {
						await event.target.useCard(
							{ name: "sha", nature: "fire" },
							game.filterPlayer(p => p != event.target)
						);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "sha", nature: "fire" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"对所有其他角色使用雷【杀】": {
					content: async function (event, trigger, player) {
						await event.target.useCard(
							{ name: "sha", nature: "thunder" },
							game.filterPlayer(p => p != event.target)
						);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "sha", nature: "thunder" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"对所有其他角色使用【决斗】": {
					content: async function (event, trigger, player) {
						await event.target.useCard(
							{ name: "juedou" },
							game.filterPlayer(p => p != event.target)
						);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "juedou" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				"对所有其他角色使用【顺手牵羊】": {
					content: async function (event, trigger, player) {
						await event.target.useCard(
							{ name: "shunshou" },
							game.filterPlayer(p => p != event.target)
						);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "shunshou" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				从牌堆或弃牌堆随机获得两张红色牌: {
					content: async function (event, trigger, player) {
						let cards = Array.from(ui.cardPile.childNodes)
							.concat(...ui.discardPile.childNodes)
							.filter(c => get.color(c) == "red")
							.randomGets(2);
						if (cards.length) {
							await event.target.gain("gain2", cards);
						}
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer), 0);
						return sumEff;
					},
				},
				从牌堆或弃牌堆随机获得两张黑色牌: {
					content: async function (event, trigger, player) {
						let cards = Array.from(ui.cardPile.childNodes)
							.concat(...ui.discardPile.childNodes)
							.filter(c => get.color(c) == "black")
							.randomGets(2);
						if (cards.length) {
							await event.target.gain("gain2", cards);
						}
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer), 0);
						return sumEff;
					},
				},
				从牌堆或弃牌堆随机获得两张基本牌: {
					content: async function (event, trigger, player) {
						let cards = Array.from(ui.cardPile.childNodes)
							.concat(...ui.discardPile.childNodes)
							.filter(c => get.type(c) == "basic")
							.randomGets(2);
						if (cards.length) {
							await event.target.gain("gain2", cards);
						}
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer), 0);
						return sumEff;
					},
				},
				从牌堆或弃牌堆随机获得两张锦囊牌: {
					content: async function (event, trigger, player) {
						let cards = Array.from(ui.cardPile.childNodes)
							.concat(...ui.discardPile.childNodes)
							.filter(c => get.type2(c) == "trick")
							.randomGets(2);
						if (cards.length) {
							await event.target.gain("gain2", cards);
						}
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer), 0);
						return sumEff;
					},
				},
				从牌堆或弃牌堆随机获得两张装备牌: {
					content: async function (event, trigger, player) {
						let cards = Array.from(ui.cardPile.childNodes)
							.concat(...ui.discardPile.childNodes)
							.filter(c => get.type(c) == "equip")
							.randomGets(2);
						if (cards.length) {
							await event.target.gain("gain2", cards);
						}
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer), 0);
						return sumEff;
					},
				},
				受到1点伤害: {
					content: async function (event, trigger, player) {
						await event.target.damage("nosource");
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => get.damageEffect(current, player, viewer), 0);
						return sumEff;
					},
				},
				受到1点火焰伤害: {
					content: async function (event, trigger, player) {
						await event.target.damage("fire", "nosource");
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.damageEffect(current, player, viewer, "fire"), 0);
						return sumEff;
					},
				},
				受到1点雷电伤害: {
					content: async function (event, trigger, player) {
						await event.target.damage("thunder", "nosource");
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.damageEffect(current, player, viewer, "thunder"), 0);
						return sumEff;
					},
				},
				对其他角色各造成1点伤害: {
					content: async function (event, trigger, player) {
						for (let target of game.filterPlayer(p => p != event.target).sortBySeat()) {
							await target.damage(event.target);
						}
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.damageEffect(current, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				},
				加1点体力上限: {
					content: async function (event, trigger, player) {
						await event.target.gainMaxHp();
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
				},
				减1点体力上限: {
					content: async function (event, trigger, player) {
						await event.target.loseMaxHp();
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum - get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
				},
				回复1点体力: {
					content: async function (event, trigger, player) {
						if (event.target.isDamaged()) {
							await event.target.recover();
						}
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.recoverEffect(current, player, viewer), 0);
						return sumEff;
					},
				},
				回复2点体力: {
					content: async function (event, trigger, player) {
						if (event.target.isDamaged()) {
							await event.target.recover(2);
						}
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.recoverEffect(current, player, viewer) * 1.2, 0);
						return sumEff;
					},
				},
				失去1点体力: {
					content: async function (event, trigger, player) {
						await event.target.loseHp();
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "losehp" }, player, viewer), 0);
						return sumEff;
					},
				},
				失去2点体力: {
					content: async function (event, trigger, player) {
						await event.target.loseHp(2);
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "losehp" }, player, viewer) * 1.2, 0);
						return sumEff;
					},
				},
				失去1点体力然后摸五张牌: {
					content: async function (event, trigger, player) {
						await event.target.loseHp();
						if (event.target.isIn()) {
							await event.target.draw(5);
						}
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => {
							let losehp = get.effect(current, { name: "losehp" }, player, viewer) * 1.2,
								draw = get.effect(current, { name: "draw" }, player, viewer) * 1.4;
							return sum + losehp + draw;
						}, 0);
						return sumEff;
					},
				},
				"摸牌阶段摸牌数+1": {
					content: async function (event, trigger, player) {
						await get.info("jlsg_tiangong_draw").change(event.target);
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
				},
				摸两张牌: {
					content: async function (event, trigger, player) {
						await event.target.draw(2);
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer) * 1.1, 0);
						return sumEff;
					},
				},
				摸三张牌: {
					content: async function (event, trigger, player) {
						await event.target.draw(3);
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer) * 1.2, 0);
						return sumEff;
					},
				},
				摸四张牌: {
					content: async function (event, trigger, player) {
						await event.target.draw(4);
					},
					positive(targets, player, viewer) {
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "draw" }, player, viewer) * 1.3, 0);
						return sumEff;
					},
				},
				随机弃置两张牌: {
					content: async function (event, trigger, player) {
						let num = event.target.countDiscardableCards(event.target, "he");
						if (num > 0) {
							await event.target.randomDiscard(Math.min(num, 2));
						}
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + -get.attitude(viewer, current) * att * 1.1, 0);
						return sumEff;
					},
				},
				随机弃置三张牌: {
					content: async function (event, trigger, player) {
						let num = event.target.countDiscardableCards(event.target, "he");
						if (num > 0) {
							await event.target.randomDiscard(Math.min(num, 3));
						}
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + -get.attitude(viewer, current) * att * 1.2, 0);
						return sumEff;
					},
				},
				随机弃置四张牌: {
					content: async function (event, trigger, player) {
						let num = event.target.countDiscardableCards(event.target, "he");
						if (num > 0) {
							await event.target.randomDiscard(Math.min(num, 4));
						}
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + -get.attitude(viewer, current) * att * 1.3, 0);
						return sumEff;
					},
				},
				随机获得其他角色各一张牌: {
					content: async function (event, trigger, player) {
						const targets = game.filterPlayer(p => p != event.target).sortBySeat();
						for (let target of targets) {
							const cards = target.getGainableCards(event.target, "he");
							if (cards.length) {
								await event.target.gain(cards.randomGets(1), target, "giveAuto");
							}
						}
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(p => p != player && p.countGainableCards(player, "he")).sortBySeat();
						let sumEff = targets.reduce((sum, current) => sum + Math.sign(get.effect(current, { name: "shunshou_copy2" }, player, viewer)), 0);
						return sumEff;
					},
					multi: true,
				},
				随机将所有手牌分配给其他角色: {
					content: async function (event, trigger, player) {
						let players = game.filterPlayer(p => p != event.target);
						if (!players.length) {
							return;
						}
						let dis = new Map();
						let cards = event.target.getCards("h");
						for (let c of cards) {
							let target = players.randomGet();
							if (!dis.has(target)) {
								dis.set(target, []);
							}
							dis.get(target).push(c);
						}
						await game
							.loseAsync({
								gain_list: Array.from(dis.entries()),
								player: event.target,
								cards: cards,
								giver: event.target,
								animate: "giveAuto",
							})
							.setContent("gaincardMultiple");
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						let sumEff = targets.reduce((sum, current) => sum + -get.attitude(viewer, current) * att, 0);
						return sumEff;
					},
					multi: true,
				},
				与手牌数更少的随机角色交换手牌: {
					content: async function (event, trigger, player) {
						let target = game.filterPlayer(p => p.countCards("h") < event.target.countCards("h")).randomGet();
						if (target) {
							await event.target.swapHandcards(target);
						}
					},
					positive(targets, player, viewer) {
						let att = Math.sign(get.attitude(viewer, player));
						targets = game.filterPlayer(p => p.countCards("h") < player.countCards("h"));
						let sumEff = targets.reduce((sum, current) => sum + get.attitude(viewer, current) * att * 1.3, 0);
						return sumEff;
					},
				},
				弃置所有牌并摸等量的牌: {
					content: async function (event, trigger, player) {
						let cards = event.target.getDiscardableCards(event.target, "he");
						await event.target.discard(cards);
						await event.target.draw(cards.length);
					},
					positive(targets, player, viewer) {
						return Math.sign(get.attitude(viewer, player));
					},
				},
			};
			get.info("jlsgsy_bolue").initList();
			let groups = new Set(lib.jlsg.characterList.map(c => get.character(c, 1)));
			for (let g of groups) {
				result[`随机获得一个${lib.translate[g]}势力技能`] = {
					content: async function (event, trigger, player) {
						let skills = event.target.getSkills(null, false, false);
						if (!_status.jlsgsy_bolue_list) {
							get.info("jlsgsy_bolue").initList();
						}
						// 使用副本过滤，避免原地删除污染与博略共用的全局技能池
						let skillsList = _status.jlsgsy_bolue_list[lib.skill[event.getParent().name]?.groupType]?.slice() || [];
						skillsList.removeArray(game.filterPlayer(null, undefined, true).reduce((list, current) => list.addArray(current.getSkills(null, false, false)), []));
						skillsList = skillsList.filter(skill => !lib.jlsg.skillDisabled(skill, event.target));
						if (skillsList.length) {
							await event.target.addSkills(skillsList.randomGet());
						}
					},
					positive(targets, player, viewer) {
						return Math.sign(get.attitude(viewer, player));
					},
					groupType: g,
				};
			}
			let jlsg_qs = false;
			if (_status.connectMode) {
				if (lib.configOL.cardPack.includes("jlsg_qs")) {
					jlsg_qs = true;
				}
			} else if (lib.config.cards.includes("jlsg_qs")) {
				jlsg_qs = true;
			}
			if (jlsg_qs) {
				result["视为使用【望梅止渴】"] = {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "jlsgqs_wangmeizhike" }, true);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "jlsgqs_wangmeizhike" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				};
				result["视为使用【草船借箭】"] = {
					content: async function (event, trigger, player) {
						await event.target.chooseUseTarget({ name: "jlsgqs_caochuanjiejian" }, true);
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer(current => current != player);
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "jlsgqs_caochuanjiejian" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				};
				result["视为对自己使用【梅】"] = {
					content: async function (event, trigger, player) {
						await event.target.useCard({ name: "jlsgqs_mei" }, event.target);
					},
					positive(targets, player, viewer) {
						targets = [player];
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "jlsgqs_mei" }, player, viewer), 0);
						return sumEff;
					},
				};
				result["视为对所有角色使用【梅】"] = {
					content: async function (event, trigger, player) {
						await event.target.useCard({ name: "jlsgqs_mei" }, game.filterPlayer().sortBySeat(event.target));
					},
					positive(targets, player, viewer) {
						targets = game.filterPlayer();
						let sumEff = targets.reduce((sum, current) => sum + get.effect(current, { name: "jlsgqs_mei" }, player, viewer), 0);
						return sumEff;
					},
					multi: true,
				};
			}
			delete this.effects;
			this.effects = result;
			return result;
		},
		subSkill: {
			handcard: {
				charlotte: true,
				change(player) {
					player.addSkill("jlsg_tiangong_handcard");
					player.addMark("jlsg_tiangong_handcard");
					game.log(player, "的手牌上限", "#y+", "1");
				},
				mod: {
					maxHandcard(player, num) {
						const add = player.storage.jlsg_tiangong_handcard;
						if (typeof add == "number") {
							return num + add;
						}
					},
				},
				markimage: "image/card/handcard.png",
				intro: {
					content(num, player) {
						return `手牌上限+${num}`;
					},
				},
			},
			useSha: {
				charlotte: true,
				change(player) {
					player.addSkill("jlsg_tiangong_useSha");
					player.addMark("jlsg_tiangong_useSha");
					game.log(player, "使用【杀】次数上限", "#y+", "1");
				},
				mod: {
					cardUsable(card, player, num) {
						const add = player.storage.jlsg_tiangong_useSha;
						if (card.name == "sha") {
							return num + add;
						}
					},
				},
				marktext: "机",
				intro: {
					content(num, player) {
						return `使用【杀】次数上限+${num}`;
					},
				},
			},
			draw: {
				charlotte: true,
				change(player) {
					player.addSkill("jlsg_tiangong_draw");
					player.addMark("jlsg_tiangong_draw");
					game.log(player, "摸牌阶段摸牌数", "#y+", "1");
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				forced: true,
				filter(event, player) {
					return !event.numFixed && player.countMark("jlsg_tiangong_draw");
				},
				async content(event, trigger, player) {
					trigger.num += player.countMark("jlsg_tiangong_draw");
				},
				marktext: "机",
				intro: {
					content(num, player) {
						return `摸牌阶段摸牌数+${num}`;
					},
				},
			},
		},
	},
	jlsg_linglong: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["damageBegin3", "loseHpBefore", "loseMaxHpBefore", "changeSkillsBefore"],
		},
		filter(event, player) {
			if (event.name == "damage") {
				if (!event.source || event.source == player) {
					return false;
				}
			} else if (event.name == "changeSkills") {
				if (event.getParent().name == "jlsg_linglong") {
					return false;
				}
				if (!event.removeSkill.length) {
					return false;
				}
			} else {
				if (event.getParent().player == player) {
					return false;
				}
			}
			return get.info("jlsg_linglong").validTargets(player, event.removeSkill).length;
		},
		async cost(event, trigger, player) {
			const { validTargets } = get.info(event.skill);
			const targets = validTargets(player, trigger.removeSkill);
			let prompt = `###${get.prompt("jlsg_linglong")}###选择失去技能的角色`;
			if (trigger.name == "changeSkills") {
				prompt += `来抵消失去${trigger.removeSkill.map(s => `【${get.translation(s)}】`).join("")}`;
			} else {
				let eff = {
					damage: "受到伤害",
					loseHp: "失去体力",
					loseMaxHp: "扣减体力上限",
				}[trigger.name];
				prompt += `来抵消或转移<span style="font-weight: bold;">${eff}</span>效果`;
			}
			event.result = await player
				.chooseTarget(prompt, (_, player, target) => {
					return get.event().targets.includes(target);
				})
				.set("ai", target => get.info("jlsg_linglong").getTargetValue(target, get.player(), get.event().getParent().getTrigger()))
				.set("targets", targets)
				.forResult();
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
			} = event;
			let skills, removeSkill;
			if (target == player) {
				skills = get.info("jlsg_linglong").validSkillsSelf(target, trigger.removeSkill);
			} else {
				skills = get.info("jlsg_linglong").validSkillsOthers(target);
			}
			if (skills.length == 1) {
				removeSkill = skills;
			} else {
				const next = player
					.chooseButton([`玲珑:请选择${get.translation(target)}失去的技能`, [skills.map(s => [s, get.translation(s)]), "tdnodes"]])
					.set("forced", true)
					.set("ai", button => {
						const { target, player } = get.event();
						return get.info("jlsg_linglong").getSkillLoseValue(target, player, button.link);
					})
					.set("target", target);
				if (trigger.name == "changeSkills" && trigger.removeSkill.length > 1) {
					next.set("selectButton", [1, trigger.removeSkill.length]);
				}
				const chooseRemove = await next.forResult();
				if (!chooseRemove?.bool) {
					return;
				}
				removeSkill = chooseRemove.links;
			}
			await target.removeSkills(removeSkill);
			if (trigger.name != "changeSkills") {
				if (target == player) {
					trigger.cancel();
				} else {
					trigger.player = target;
				}
				return;
			}
			let retainSkill;
			if (removeSkill.length >= trigger.removeSkill.length) {
				retainSkill = trigger.removeSkill;
			} else {
				const next = player.chooseButton([`玲珑:请选择${get.translation(removeSkill.length)}个技能不被失去`, [trigger.removeSkill.map(s => [s, get.translation(s)]), "tdnodes"]]);
				next.set("forced", true);
				next.set("selectButton", removeSkill.length);
				next.set("ai", button => get.info("jlsg_linglong").getSkillValue(button.link, get.player()));
				const chooseRetain = await next.forResult();
				if (!chooseRetain.bool) {
					return;
				}
				retainSkill = chooseRetain.links;
			}
			trigger.removeSkill.removeArray(retainSkill);
			game.log(
				player,
				"失去",
				...retainSkill.map(i => {
					return "#g【" + get.translation(i) + "】";
				}),
				"技能的效果被抵消了"
			);
			if (!trigger.addSkill.length && !trigger.removeSkill.length) {
				await trigger.cancel();
			}
		},
		validSkillsSelf(player, ignoreSkills) {
			let skills = player
				.getSkills(null, false, false)
				.removeArray(player.getStockSkills())
				.filter(s => lib.translate[s] && lib.translate[s + "_info"] && lib.skill[s] && !lib.skill[s].charlotte);
			if (ignoreSkills) {
				skills.removeArray(ignoreSkills);
			}
			return skills;
		},
		validSkillsOthers(player) {
			return player.getSkills(null, false, false).filter(s => s.startsWith("jlsg_tiangong_jiguan_"));
		},
		validTargets(player, ignoreSkills) {
			const { validSkillsOthers, validSkillsSelf } = get.info("jlsg_linglong");
			let result = game.filterPlayer(p => p != player && validSkillsOthers(p).length);
			let skills = validSkillsSelf(player, ignoreSkills);
			if (skills.length) {
				result.push(player);
			}
			return result;
		},
		/**
		 * AI：估算一个非初始技能对持有者的价值。
		 * 机关技能的价值由自身效果决定；其余技能无法精确评估，
		 * 但初始技能是武将的立身之本，价值必须远高于任何机关技能。
		 */
		getSkillValue(skill, holder) {
			const info = lib.skill[skill];
			if (info && typeof info.positive == "function" && typeof info.targetFilter == "function") {
				const targets = info.targetFilter(holder) || [];
				let value = targets.length ? info.positive(targets, holder, holder) : 0;
				if (typeof value != "number" || !isFinite(value)) {
					value = 1;
				}
				return Math.max(1, Math.min(6, Math.abs(value) / 3));
			}
			if (holder.getStockSkills().includes(skill)) {
				return 12;
			}
			return 5;
		},
		/**
		 * AI：评估玲珑要规避的效果对玩家的威胁。
		 * 伤害类以「是否进入濒死」为最高权重，体力上限则是长期资源，
		 * 失去技能类按被夺走的技能价值换算。
		 */
		getTriggerValue(player, trigger) {
			if (trigger.name == "changeSkills") {
				let value = 0;
				for (const skill of trigger.removeSkill) {
					value += get.info("jlsg_linglong").getSkillValue(skill, player);
				}
				return value;
			}
			const num = typeof trigger.num == "number" ? trigger.num : 1;
			// 体力上限降到 0 会直接濒死，属于必须规避的情况
			if (trigger.name == "loseMaxHp") {
				if (player.maxHp <= num) {
					return 200;
				}
				return num * 3 + (player.maxHp <= num + 1 ? 4 : 0);
			}
			const remain = player.hp - num;
			let value = num * 1.8;
			if (remain <= 0) {
				value += 120;
			} else if (remain == 1) {
				value += 3;
			}
			if (player.hp <= 1) {
				value += 2;
			}
			return value;
		},
		/**
		 * AI：评估玲珑的目标选择。
		 * 选择自己时，代价是一个非初始技能；选择其他角色时，效果改由该角色承担，
		 * 因此对敌方是「规避效果 + 削弱对手」的双赢，对友方则要额外扣分。
		 */
		getTargetValue(target, player, trigger) {
			const info = get.info("jlsg_linglong");
			const gain = info.getTriggerValue(player, trigger);
			if (gain <= 0) {
				return 0;
			}
			if (target == player) {
				const skills = info.validSkillsSelf(player, trigger.removeSkill);
				if (!skills.length) {
					return 0;
				}
				const cost = Math.min(...skills.map(skill => info.getSkillValue(skill, player)));
				return gain - cost;
			}
			const skills = info.validSkillsOthers(target);
			if (!skills.length) {
				return 0;
			}
			const sgn = get.sgn(get.attitude(player, target));
			if (!sgn) {
				return 0;
			}
			const cost = Math.min(...skills.map(skill => info.getSkillValue(skill, target)));
			// 失去技能类效果无法转移，指定他人只相当于取消该效果
			if (trigger.name == "changeSkills") {
				return gain - sgn * cost;
			}
			// 其余效果改由该角色承担：敌方承担是双赢，友方承担需要更谨慎
			const weight = sgn < 0 ? 1.1 : 0.85;
			return gain - sgn * (gain + cost) * weight;
		},
		/**
		 * AI：选择要让目标失去的技能，敌方取价值最高的，友方取价值最低的。
		 */
		getSkillLoseValue(target, player, skill) {
			const value = get.info("jlsg_linglong").getSkillValue(skill, target);
			if (target == player) {
				return -value;
			}
			return get.sgn(get.attitude(player, target)) < 0 ? value : -value;
		},
	},
	jlsg_bamen: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseUseBegin",
		},
		forced: true,
		async content(event, trigger, player) {
			await player.chooseToDiscard(true, "h", player.countCards("h"));
			let list = [];
			for (let i = 0; i < ui.cardPile.childElementCount; i++) {
				const card = ui.cardPile.childNodes[i];
				const name = get.name(card, false);
				if (list.some(c => get.name(c, false) === name)) {
					if (name == "sha") {
						if (list.some(c => c.name == "sha" && get.nature(card) === get.nature(c))) {
							continue;
						}
					} else {
						continue;
					}
				}
				list.add(card);
				if (list.length >= 8) {
					break;
				}
			}
			if (list.length) {
				await player.gain(list, "draw2");
			}
			if (list.length < 8) {
				const result = await player
					.chooseTarget(`八门：请选择一名其他角色受到${8 - list.length}点雷电伤害`, lib.filter.notMe)
					.set("ai", target => lib.jlsg.ai.aiOffenseScore(get.player(), target, get.event().num, "thunder"))
					.set("num", 8 - list.length)
					.forResult();
				if (result.bool && result.targets) {
					await result.targets[0].damage("thunder", 8 - list.length);
				}
			}
		},
	},
	jlsg_gucheng: {
		audio: "ext:极略/audio/skill:2",
		onremove: true,
		mod: {
			aiOrder(player, card, num) {
				if (!["basic", "trick"].includes(get.type(card))) {
					return;
				}
				let used = player.getStorage("jlsg_gucheng", []);
				if (used.some(i => i.name == card.name)) {
					if (card.name == "sha") {
						if (used.some(i => i.name == "sha" && i.nature == get.nature(card))) {
							return;
						}
					} else {
						return;
					}
				}
				if (
					game.hasPlayer(cur => {
						if (cur == player) {
							return false;
						}
						player.setStorage("jlsg_gucheng_check", true);
						if (-get.effect(player, card, cur, player) > player.getUseValue(card)) {
							player.removeStorage("jlsg_gucheng_check");
							return true;
						}
						player.removeStorage("jlsg_gucheng_check");
						return false;
					})
				) {
					return 0;
				}
			},
		},
		mark: true,
		intro: {
			content(_, player, skill) {
				let used = player.getStorage("jlsg_gucheng", []);
				if (!used.length) {
					return "";
				}
				return "使用过：" + used.map(n => get.translation(n)).join(" ");
			},
		},
		trigger: {
			player: "useCard",
			global: "useCardToPlayered",
		},
		firstDo: true,
		forced: true,
		popup: false,
		filter(event, player) {
			if (event.name == "useCardToPlayered") {
				if (event.getParent().excluded.includes(player)) {
					return false;
				}
				if (event.player == player) {
					return false;
				}
				if (!(event._targets || event.targets).includes(player)) {
					return false;
				}
			}
			if (!["basic", "trick"].includes(get.type(event.card))) {
				return false;
			}
			let card = { name: event.card.name, nature: get.nature(event.card) },
				used = player.getStorage("jlsg_gucheng");
			if (card.name != "sha") {
				return !used.some(i => i.name == card.name);
			}
			return !used.some(i => i.name == "sha" && i.nature == card.nature);
		},
		async content(event, trigger, player) {
			if (trigger.name == "useCardToPlayered") {
				player.logSkill("jlsg_gucheng");
				trigger.getParent().excluded.add(player);
			} else {
				let card = { name: trigger.card.name, nature: get.nature(trigger.card) };
				const storage = player.getStorage(event.name, []);
				storage.add(card);
				player.setStorage(event.name, storage, true);
			}
		},
		ai: {
			effect: {
				target(card, player, target, current) {
					if (target.storage.jlsg_gucheng_check) {
						return;
					}
					if (player != target && ["basic", "trick"].includes(get.type(card))) {
						let used = target.getStorage("jlsg_gucheng", []);
						if ((card.name != "sha" && !used.some(i => i.name == card.name)) || (card.name == "sha" && !used.some(i => i.name == "sha" && i.nature == card.nature))) {
							return "zeroplayertarget";
						}
					}
				},
			},
		},
	},
	jlsg_yingshi: {
		mod: {
			targetInRange(card, player) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_yingshi"))) {
					return true;
				}
			},
			cardUsable(card, player) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_yingshi"))) {
					return Infinity;
				}
			},
			aiOrder(player, card, num) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_yingshi"))) {
					if (_status.currentPhase != player) {
						return num + 2;
					} else {
						return num - 2;
					}
				}
			},
			aiUseful(player, card, num) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_yingshi"))) {
					return 0;
				}
			},
		},
		mark: true,
		marktext: "鹰",
		intro: {
			mark(dialog, storage, player) {
				if (storage.length) {
					if (player == game.me || player.isUnderControl()) {
						dialog.add([storage, "vcard"]);
					} else {
						return "已有" + storage.length + "张牌";
					}
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["gameDrawEnd", "phaseEnd"],
		},
		forced: true,
		filter(event, player) {
			if (event.name == "phase") {
				const cards = player.getStorage("jlsg_yingshi", []).filter(card => ["e", "h", "j", "c", "d", "o"].includes(get.position(card))),
					hs = player.getCards("h", card => get.type(card) == "basic" && card.hasGaintag("jlsg_yingshi"));
				return cards.concat(hs).some((card, index, arr) => arr.indexOf(card) == arr.lastIndexOf(card));
			}
			return true;
		},
		async content(event, trigger, player) {
			if (event.triggername == "gameDrawEnd") {
				const vcards = [];
				for (let name of lib.inpile) {
					if (get.type(name) == "basic") {
						vcards.push(["基本", "", name]);
					}
					if (name == "sha") {
						for (let nature of lib.inpile_nature) {
							vcards.push(["基本", "", "sha", nature]);
						}
					}
				}
				if (vcards.length) {
					const result = await player
						.chooseButton([`鹰视：请选择要获得的一张基本牌`, [vcards, "vcard"]], true)
						.set("ai", button => {
							const player = get.player(),
								name = button.link[2];
							if (name == "hufu") {
								return 1;
							} else if (name == "tao") {
								return lib.jlsg.ai.aiNeedDefend(player) || player.isDamaged() ? 2 : 0.8;
							} else if (name == "sha") {
								return game.hasPlayer(target => lib.jlsg.ai.aiAttitude(player, target) < 0) ? 1.5 : 0.2;
							} else if (name == "jiu") {
								return player.isDamaged() ? 0.7 : 0.3;
							}
							return 0.1;
						})
						.forResult();

					if (result?.bool && result.links?.length) {
						let card = get.cardPile(card => {
							if (result.links[0][2] != card.name) {
								return false;
							}
							return get.nature(card) == result.links[0][3];
						});
						if (card) {
							await player.gain(card, "draw2");
						}
					}
				}
				const cards = player.getCards("h", card => get.type(card) == "basic");
				if (cards.length) {
					player.addGaintag(cards, "jlsg_yingshi");
					player.markAuto("jlsg_yingshi", cards);
				}
			} else {
				const lose_list = [],
					cards = [],
					otherCards = ["cardPile", "discardPile"].flatMap(pos => Array.from(ui[pos].childNodes)).filter(c => player.hasStorage("jlsg_yingshi", c));
				cards.addArray(otherCards);
				for (let p of game.filterPlayer(p => p != player)) {
					let pCards = p.getCards("hej", c => player.hasStorage("jlsg_yingshi", c));
					if (pCards.length) {
						lose_list.push([p, pCards]);
						cards.addArray(pCards);
					}
				}
				await game
					.loseAsync({
						player,
						lose_list,
						cards,
						otherCards,
						animate: "give",
						visible: true,
						gaintag: ["jlsg_yingshi"],
					})
					.setContent(lib.jlsg.gaincardToOne);
				await game.delayx();
			}
		},
		group: ["jlsg_yingshi_gain", "jlsg_yingshi_draw"],
		subSkill: {
			gain: {
				sourceSkill: "jlsg_yingshi",
				trigger: {
					global: ["gainAfter", "loseAsyncAfter"],
				},
				getIndex(event, player) {
					return game
						.filterPlayer(current => {
							return event.getg && event.getg(current).length;
						})
						.sortBySeat(_status.currentPhase);
				},
				filter(event, player, name, target) {
					if (!target) {
						return false;
					}
					const gain = event.getg(target),
						storage = player.getStorage("jlsg_yingshi", []);
					let cards = gain.filter(c => storage.includes(c));
					if (target != player) {
						return cards.length;
					} else {
						let targets = game.filterPlayer2(current => {
							if (!event.getl || !event.getl(current)) {
								return false;
							}
							let lose = event.getl(current);
							let cards2 = gain.filter(c => lose.cards2.includes(c));
							if (!cards2.length) {
								return false;
							}
							if (cards2.some(c => get.type(c, null, false) != "basic")) {
								return false;
							}
							return true;
						});
						player.getHistory("useSkill", evt => {
							if (evt.skill != "jlsg_yingshi_gain") {
								return false;
							}
							if (!evt.targets?.length) {
								return false;
							}
							targets.removeArray(evt.targets);
						});
						return targets.length ? true : cards.length;
					}
				},
				async cost(event, trigger, player) {
					const target = event.indexedData;
					event.result = {
						bool: true,
						cost_data: target,
					};
					const gain = trigger.getg(target),
						storage = player.getStorage("jlsg_yingshi", []);
					let cards = [];
					if (target != player) {
						cards = gain.filter(c => storage.includes(c));
						if (cards.length) {
							event.result.cards = cards;
							event.result.skill_popup = false;
						}
					} else {
						let targets = game.filterPlayer2(current => {
							if (!trigger.getl(current)) {
								return false;
							}
							let lose = trigger.getl(current);
							let cards2 = gain.filter(c => lose.cards2.includes(c));
							if (!cards2.length) {
								return false;
							}
							if (cards2.some(c => get.type(c, null, false) != "basic")) {
								return false;
							}
							cards.addArray(cards2);
							return true;
						});
						player.getHistory("useSkill", evt => {
							if (evt.skill != "jlsg_yingshi_gain") {
								return false;
							}
							if (!evt.targets?.length) {
								return false;
							}
							targets.removeArray(evt.targets);
						});
						event.result.cards = cards;
						if (!targets.length) {
							event.result.cards = gain.filter(c => storage.includes(c));
							event.result.skill_popup = false;
						} else {
							event.result.targets = targets;
						}
					}
				},
				async content(event, trigger, player) {
					const cards = event.cards;
					if (event.cost_data.isIn()) {
						event.cost_data.addGaintag(cards, "jlsg_yingshi");
					}
					if (event.targets) {
						const storage = player.getStorage("jlsg_yingshi", []);
						storage.addArray(cards);
						player.setStorage("jlsg_yingshi", storage, true);
					}
				},
			},
			draw: {
				sourceSkill: "jlsg_yingshi",
				trigger: {
					player: "useCardAfter",
				},
				forced: true,
				filter(event, player) {
					return player.hasHistory("lose", evt => {
						if (evt.getParent() != event) {
							return false;
						}
						for (const i in evt.gaintag_map) {
							if (evt.gaintag_map[i].includes("jlsg_yingshi")) {
								return true;
							}
						}
						return false;
					});
				},
				async content(event, trigger, player) {
					await player.draw();
				},
			},
		},
	},
	jlsg_langxi: {
		mark: true,
		marktext: "狼",
		intro: { content: "已记录:$" },
		priority: 2,
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseBefore",
			player: ["enterGame", "useCard"],
		},
		filter(event, player) {
			if (event.name == "useCard") {
				if (get.type(event.card) != "trick" || event.card.name == "wuxie") {
					return false;
				}
				return player.hasHistory("lose", evt => {
					if (evt.getParent() != event || !evt || !evt.hs) {
						return false;
					}
					return event.cards.every(card => evt.hs.includes(card)) && !player.getStorage("jlsg_langxi", []).includes(event.card.name);
				});
			} else {
				return event.name != "phase" || game.phaseNumber == 0;
			}
		},
		async cost(event, trigger, player) {
			const storage = player.getStorage(event.skill, []);
			if (event.triggername != "useCard") {
				const vcards = [];
				for (const name of lib.inpile) {
					if (name == "wuxie") {
						continue;
					}
					if (storage.includes(name)) {
						continue;
					}
					if (get.type(name) == "trick") {
						vcards.push(["锦囊", "", name]);
					}
				}
				if (!vcards.length) {
					return;
				}
				const result = await player
					.chooseButton([`狼袭：请选择要标记的一张普通锦囊牌`, [vcards, "vcard"]], true)
					.set("ai", button => {
						const name = button.link[2];
						if (get.tag(name, "damage")) {
							return 1;
						} else {
							const cards = get.selectableButtons();
							if (!cards.some(button => get.tag(button.link[2], "damage"))) {
								return get.tag(name, "respondSha") ? 0.8 : get.tag(name, "draw") ? 0.6 : get.tag(name, "discard") ? 0.5 : 0.3;
							} else {
								return 0;
							}
						}
					})
					.forResult();
				event.result = { bool: result?.bool, cost_data: result?.links?.[0]?.[2] };
			} else {
				event.result = await player
					.chooseBool(`###狼袭：是否将${get.translation(trigger.card.name)}标记为“狼”？###狼（${get.translation(storage)}）`)
					.set("ai", (event, player) => {
						if (!lib.inpile.some(card => get.tag(card, "damage"))) {
							return 1;
						} else {
							return get.tag(trigger.card, "damage");
						}
					})
					.forResult();
			}
		},
		async content(event, trigger, player) {
			const name = event.cost_data || trigger.card.name;
			player.markAuto("jlsg_langxi", [name]);
		},
		group: "jlsg_langxi_use",
		subSkill: {
			use: {
				audio: "jlsg_langxi",
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					if (get.type(event.card) != "trick") {
						return false;
					}
					if (!player.getStorage("jlsg_langxi", []).length) {
						return false;
					}
					if (!event.cards) {
						return false;
					}
					if (event.targets.every(target => !target.isIn())) {
						return false;
					}
					return player.hasHistory("lose", evt => {
						if (!evt || evt.getParent() != event || !evt.hs) {
							return false;
						}
						return event.cards.every(card => evt.hs.includes(card));
					});
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseTarget(`###狼袭：请选择“狼袭”牌的目标###（${get.translation(player.getStorage("jlsg_langxi", []))}）`)
						.set("filterTarget", (card, player, target) => trigger.targets.filter(i => i.isIn()).includes(target))
						.set("selectTarget", () => [1, trigger.targets.filter(target => target.isIn()).length])
						.set("ai", target => {
							let eff = 0,
								player = get.player();
							const storage = player.getStorage("jlsg_langxi", []);
							for (let name of storage) {
								eff += get.effect(target, { name: name }, player, player);
							}
							return eff;
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const cards = player.getStorage("jlsg_langxi", []);
					event.targets.sortBySeat();
					for (let i = 0; i < cards.length; i++) {
						let targetx = event.targets.filter(i => i.isIn());
						await player.useCard({ name: cards[i], isCard: true }, targetx);
						await game.delayx();
					}
				},
			},
		},
	},
	jlsg_shenyin: {
		audio: "ext:极略/audio/skill:2",
		marktext: "隐",
		intro: {
			content(storage, player, skill) {
				let str = `共有${player.countMark(skill)}个标记`;
				if (player == game.me || player.isUnderControl()) {
					str += `<br>${get.info(skill).getInfo(player)}`;
				}
				return str;
			},
		},
		init2(player, skill) {
			if (!player.hasStorage(skill + "record")) {
				get.info(skill).record(player);
			}
		},
		onremove(player, skill) {
			if (player.hasMark(skill)) {
				player.useSkill("jlsg_shenyin_dying", false);
			} else {
				player.removeStorage("jlsg_shenyin_record");
			}
		},
		priority: 1,
		trigger: {
			global: "phaseBefore",
			player: ["enterGame", "phaseBegin"],
			source: "die",
		},
		filter(event, player, name) {
			if (name == "die") {
				return event.player != player;
			}
			if (name == "phaseBegin") {
				return player.hasMark("jlsg_shenyin");
			} else {
				return name != "phaseBefore" || game.phaseNumber == 0;
			}
		},
		locked: true,
		async cost(event, trigger, player) {
			if (event.triggername != "phaseBegin") {
				event.result = { bool: true };
			} else {
				event.result = await player
					.chooseBool(() => true)
					.set("prompt2", get.info(event.skill).getInfo(player))
					.set("prompt", "神隐：是否记录当前信息并获得一枚“神隐”标记？")
					.forResult();
			}
		},
		async content(event, trigger, player) {
			if (event.triggername != "die") {
				get.info(event.name).record(player);
			}
			player.addMark("jlsg_shenyin", 1);
			player.markSkill("jlsg_shenyin");
		},
		record(player, norecord = false) {
			let hp = player.getHp(),
				maxhp = player.maxHp,
				skills = player.getSkills(null, false, false).filter(i => lib.translate[i] != undefined),
				ying = player.getStorage("jlsg_yingshi", []),
				lang = player.getStorage("jlsg_langxi", []);
			const list = {
				体力: Number(hp.toString().slice()),
				体力上限: Number(maxhp.toString().slice()),
				技能: skills.slice(),
				鹰标记牌: ying.slice(),
				狼标记牌: lang.slice(),
			};
			if (!norecord) {
				player.setStorage("jlsg_shenyin_record", list, true);
			}
			return list;
		},
		getInfo(player, num) {
			const translate = function (arr, player) {
				let list = {};
				for (let i = 0; i < lib.inpile.length; i++) {
					const card = lib.inpile[i];
					if (get.type(card, null, player) != "basic") {
						continue;
					}
					let name;
					name = get.translation(card);
					list[name] = 0;
					if (name == "杀") {
						for (let nature of lib.inpile_nature) {
							name = lib.translate["nature_" + nature] || lib.translate[nature] || "";
							name += "杀";
							list[name] = 0;
						}
					}
				}
				for (const str of arr) {
					let str2 = get.translation(str.name);
					if (str2 == "杀") {
						str2 = "";
						if (typeof str.nature == "string") {
							let natures = str.nature.split(lib.natureSeparator).sort(lib.sort.nature);
							for (let nature of natures) {
								str2 += lib.translate["nature_" + nature] || lib.translate[nature] || "";
							}
						}
						str2 += "杀";
					}
					if (list[str2] && typeof list[str2] == "number") {
						list[str2]++;
					} else {
						list[str2] = 1;
					}
				}
				const cardsInfo = Object.entries(list).filter(i => i[1] != 0);
				let resultStr = [];
				for (let i = 0; i < cardsInfo.length; i++) {
					let info = cardsInfo[i];
					resultStr.push(`${info[1]}张<span class="yellowtext">${info[0]}</span>`);
				}
				if (resultStr.length) {
					resultStr = resultStr.join("，");
				}
				return resultStr;
			};
			const list1 = Object.entries(player.storage.jlsg_shenyin_record),
				list2 = Object.entries(get.info("jlsg_shenyin").record(player, true));
			let str1 = `神隐记录:`,
				str2 = `<br>当前信息:`;
			for (let i = 0; i < list1.length; i++) {
				let key1 = list1[i][0],
					value1 = list1[i][1] || "无";
				let key2 = list2[i][0],
					value2 = list2[i][1] || "无";
				if (typeof value1 != "number" && value1 != "无") {
					if (key1 == "鹰标记牌") {
						value1 = translate(value1, player);
					} else {
						value1 = `<span class="yellowtext">${get.translation(value1)}</span>`;
					}
				} else {
					value1 = `<span class="yellowtext">${value1}</span>`;
				}
				if (typeof value2 != "number" && value2 != "无") {
					if (key2 == "鹰标记牌") {
						value2 = translate(value2, player);
					} else {
						value2 = `<span class="yellowtext">${get.translation(value2)}</span>`;
					}
				} else {
					value2 = `<span class="yellowtext">${value2}</span>`;
				}
				str1 += `${key1}为${value1}；`;
				str2 += `${key2}为${value2}；`;
			}
			if (num == 1) {
				return str1.slice(0, -1) + "。";
			} else if (num == 2) {
				return str2.slice(0, -1) + "。";
			} else {
				return str1 + str2.slice(0, -1) + "。";
			}
		},
		group: ["jlsg_shenyin_dying"],
		subSkill: {
			dying: {
				trigger: {
					player: "dying",
				},
				locked: true,
				direct: true,
				async content(event, trigger, player) {
					const num = player.countMark("jlsg_shenyin");
					if (num == 0) {
						return;
					}
					const result = await player
						.chooseBool(() => true)
						.set("prompt", `神隐：是否弃置所有“神隐”标标记并恢复至记录状态，然后摸${get.translation(2 * num)}`)
						.set("prompt2", get.info("jlsg_shenyin").getInfo(player, 1))
						.forResult();
					if (!result?.bool) {
						return;
					}
					player.logSkill("jlsg_shenyin");
					await player.removeMark("jlsg_shenyin", num);
					await game.delayx();
					const info = player.storage.jlsg_shenyin_record;
					if (player.maxHp != info["体力上限"]) {
						const maxhp = info["体力上限"] - player.maxHp;
						if (maxhp > 0) {
							await player.gainMaxHp(maxhp);
						} else {
							await player.loseMaxHp(-maxhp);
						}
					}
					await player.recoverTo(info["体力"]);
					await player.changeSkills(info["技能"], player.getSkills(null, false, false)).set("handle", lib.jlsg.changeSkillsHandle);
					await player.removeGaintag("jlsg_yingshi", player.getCards("h"));
					player.setStorage("jlsg_yingshi", info["鹰标记牌"], true);
					await player.useSkill("jlsg_yingshi");
					player.addGaintag(info["鹰标记牌"], "jlsg_yingshi");
					player.setStorage("jlsg_langxi", info["狼标记牌"], true);
					await player.draw(2 * num);
				},
			},
		},
	},
	jlsg_chuyuan: {
		audio: "ext:极略/audio/skill:2",
		marktext: "储",
		intro: {
			markcount: "expansion",
			mark(dialog, storage, player) {
				const content = player.getExpansions("jlsg_chuyuan");
				if (content && content.length) {
					if (player == game.me || player.isUnderControl()) {
						dialog.addAuto(get.info("jlsg_chuyuan").prompt2(null, player));
						dialog.addAuto(content);
					} else {
						return "共有" + get.cnNumber(content.length) + "张储";
					}
				}
			},
			content(storage, player) {
				const content = player.getExpansions("jlsg_chuyuan");
				if (content && content.length) {
					if (player == game.me || player.isUnderControl()) {
						return `${get.info("jlsg_chuyuan").prompt2(null, player)}<br>${get.translation(content)}`;
					}
					return "共有" + get.cnNumber(content.length) + "张储";
				}
			},
		},
		trigger: {
			global: "useCardAfter",
		},
		filter(event) {
			return ["sha", "shan"].includes(get.name(event.card));
		},
		prompt(event, player) {
			const color = event.card.name == "sha" ? "黑" : "红";
			return `储元：是否摸两张牌，然后可以将一张${color}色牌置于武将牌上称为“储”？`;
		},
		prompt2(event, player) {
			const cards = player.getExpansions("jlsg_chuyuan"),
				black = cards.filter(i => get.color(i) == "black").length,
				red = cards.filter(i => get.color(i) == "red").length;
			let str1 = `<span style='color:#000000' data-nature='graymm'>${black}</span>`,
				str2 = `<span style='color:#FF0000' data-nature='watermm'>${red}</span>`;
			return `<div class='center text'>当前“储”：${cards.length}（${str1}|${str2}）</div>`;
		},
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) + 1;
		},
		async content(event, trigger, player) {
			await player.draw(2);
			const color = trigger.card.name == "sha" ? ["black", "黑"] : ["red", "红"];
			if (!player.countCards("he", c => get.color(c, player) == color[0])) {
				return;
			} else {
				let str = get.info("jlsg_chuyuan").prompt2(trigger, player);
				const { bool, cards } = await player
					.chooseCard("he", `###储元：请选择一张${color[1]}色牌置于武将牌上称为“储”###${str}`)
					.set("color", color)
					.set("filterCard", (card, player, event) => get.color(card, player) == get.event().color[0])
					.set("ai", card => {
						const player = get.player();
						return lib.jlsg.ai.aiSpendCardScore(card, player) - 2;
					})
					.forResult();
				if (!bool) {
					return;
				}
				await player.addToExpansion(player, cards, "giveAuto").set("gaintag", ["jlsg_chuyuan"]);
				player.markSkill("jlsg_chuyuan");
				player.update();
				await game.delayx();
			}
		},
		group: ["jlsg_chuyuan_effect"],
		subSkill: {
			effect: {
				mod: {
					maxHandcard(player, num) {
						const cards = player.getExpansions("jlsg_chuyuan"),
							black = cards.filter(i => get.color(i) == "black").length,
							red = cards.filter(i => get.color(i) == "red").length;
						let eff = Math.min(black, red);
						return num + eff;
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					const cards = player.getExpansions("jlsg_chuyuan"),
						black = cards.filter(i => get.color(i) == "black").length,
						red = cards.filter(i => get.color(i) == "red").length;
					let num = Math.min(black, red);
					return !event.numFixed && num > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const cards = player.getExpansions("jlsg_chuyuan"),
						black = cards.filter(i => get.color(i) == "black").length,
						red = cards.filter(i => get.color(i) == "red").length;
					let num = Math.min(black, red);
					trigger.num += num;
				},
			},
		},
	},
	jlsg_dengji: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			nocount: true,
			content: "limited",
		},
		derivation: ["jlsg_renzheng", "jlsg_jiquan"],
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			let num = player.countExpansions("jlsg_chuyuan");
			return num % 2 != 0 && num >= 5;
		},
		juexingji: true,
		limited: true,
		skillAnimation: true,
		forced: true,
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const cards = player.getExpansions("jlsg_chuyuan"),
				black = cards.filter(i => get.color(i) == "black").length,
				red = cards.filter(i => get.color(i) == "red").length;
			const num = Math.min(black, red);
			await player.gain(player, cards, "giveAuto", true);
			player.disableSkill("jlsg_dengji_awake", "jlsg_chuyuan");
			if (num == black) {
				await player.addSkills(["jlsg_renzheng"]);
			} else {
				await player.addSkills(["jlsg_jiquan"]);
			}
			const characters = get.info("jlsg_dengji").getCharacters();
			let skills = [];
			for (const name of characters) {
				if (!get.character(name)) {
					continue;
				}
				const skills2 = get.character(name).skills;
				if (!skills2 || !skills2.length) {
					continue;
				}
				for (let j = 0; j < skills2.length; j++) {
					if (skills.includes(skills2[j])) {
						continue;
					}
					if (lib.jlsg.skillDisabled(skills2[j], player)) {
						continue;
					}
					const info = lib.skill[skills2[j]];
					if (!info || (!info.trigger && !info.enable && !info.mod) || info.silent || info.hiddenSkill) {
						continue;
					}
					skills.add(skills2[j]);
				}
			}
			if (skills.length) {
				if (skills.length >= num) {
					skills = skills.randomGets(num);
				}
				await player.addSkills(skills);
			}
		},
		getCharacters() {
			const names = ["曹操", "曹芳", "曹奂", "曹髦", "曹丕", "曹睿", "曹叡", "董卓", "公孙度", "公孙恭", "公孙康", "公孙渊", "公孙瓒", "郭汜", "韩遂", "李傕", "刘备", "刘辩", "刘表", "刘禅", "刘琮", "刘宏", "刘琦", "刘协", "刘焉", "刘繇", "刘璋", "吕布", "马超", "马腾", "孟获", "士燮", "司马炎", "司马昭", "孙策", "孙登", "孙皓", "孙坚", "孙亮", "孙权", "孙休", "陶谦", "王朗", "袁尚", "袁绍", "袁术", "袁谭", "袁熙", "张角", "张鲁"];
			const characterList = lib.jlsg.characterList,
				list = [];
			for (const name of characterList) {
				if (names.includes(get.rawName(name))) {
					list.add(name);
				}
			}
			return list.randomSort();
		},
		ai: {
			combo: "jlsg_chuyuan",
		},
	},
	jlsg_jiquan: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		filterTarget: lib.filter.notMe,
		selectTarget: [1, Infinity],
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			event.targets.sortBySeat();
			for (let target of event.targets) {
				if (player.ai.shown > target.ai.shown && get.attitude(player, target) < -1) {
					player.addExpose(0.1);
				}
			}
			let history = player.getAllHistory("useSkill", e => e.skill == "jlsg_jiquan");
			for (let target of event.targets) {
				if (!player.isIn()) {
					return;
				}
				if (!target.isIn()) {
					continue;
				}
				let cnt = history.filter(e => e.event.targets.includes(target)).length;
				cnt = Math.min(cnt, 3);
				let index;
				let valid0 = cnt <= target.countGainableCards(player, "he");
				let valid1 = target.getSkills(null, false, false).length != 0;
				if (!valid0 && !valid1) {
					continue;
				}
				// 描述允许目标选择“交牌”，牌数不足时改为不交；不应因其牌不足就强制交出技能
				if (!valid1) {
					index = 0;
				} else {
					({ index } = await target
						.chooseControlList([`交给${get.translation(player)}${get.cnNumber(cnt)}张牌`, `交给${get.translation(player)}一个技能`], true, () => get.event().choice)
						.set("choice", cnt != 3 ? 0 : 1)
						.forResult());
				}
				switch (index) {
					case 0:
						if (valid0) {
							await target.chooseToGive(player, cnt, "he", true);
						}
						break;
					case 1: {
						let skills = target.getSkills(null, false, false).map(s => [s, get.translation(s)]);
						let result = await target.chooseButton([`选择一个技能交给${get.translation(player)}`, [skills, "tdnodes"]], true).forResult();
						if (result.bool) {
							let skill = result.links[0];
							target.popup(skill, "gray");
							player.popup(skill);
							await Promise.all([target.removeSkills(skill), player.addSkills(skill)]);
						}
						break;
					}
				}
			}
			if (player.maxHp <= event.targets.map(p => p.maxHp || 0).reduce((a, b) => a + b, 0)) {
				player.gainMaxHp();
				player.recover();
			}
		},
		ai: {
			threaten: 3,
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 2;
			},
			result: {
				player: 0.5,
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "disrupt") - Math.min(target.countCards("he"), 3) * 0.3;
				},
			},
		},
	},
	jlsg_renzheng: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable: 1,
		chooseButton: {
			dialog(event, player) {
				let skills = player.getSkills(null, false, false);
				let choices = [skills.map(s => [s, get.translation(s)]), "tdnodes"];
				return ui.create.dialog(`###仁政###选择交出的技能, 不选则交手牌`, choices);
			},
			select: [0, Infinity],
			check: button => 0,
			backup(links) {
				const backup = get.copy(get.info("jlsg_renzheng_backup"));
				backup.links = links;
				if (!links.length) {
					backup.filterCard = lib.filter.all;
					backup.selectCard = [1, Infinity];
					backup.ai = {
						result: {
							target(player, target) {
								if (target.hasSkillTag("nogain")) {
									return 0;
								}
								if (ui.selected.cards.length && ui.selected.cards[0].name == "du") {
									if (target.hasSkillTag("nodu")) {
										return 0;
									}
									return -10;
								}
								if (target.hasJudge("lebu")) {
									return 0;
								}
								const nh = target.countCards("h");
								const np = player.countCards("h");
								if (player.hp == player.maxHp || player.countCards("h") <= 1) {
									if (nh >= np - 1 && np <= player.hp && !target.hasSkill("haoshi")) {
										return 0;
									}
								}
								return Math.max(1, 5 - nh);
							},
						},
					};
				}
				return backup;
			},
			prompt(links, player) {
				let prompt2 = "选择一名角色，令其获得你选择的牌";
				if (links.length) {
					prompt2 = `选择一名角色，令其获得` + links.map(s => `${get.poptip(s)}`).join("、");
				}
				return `###${get.prompt("jlsg_renzheng")}###${prompt2}`;
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_renzheng",
				filterTarget(card, player, target) {
					return player != target;
				},
				ai1: lib.skill["rende"]?.check,
				discard: false,
				lose: false,
				delay: false,
				async content(event, trigger, player) {
					let target = event.target;
					let links = get.info(event.name).links;
					if (links && links.length) {
						for (let link of links) {
							player.popup(link, "gray");
							target.popup(link);
						}
						await player.removeSkills(links);
						await target.addSkills(links);
					} else {
						await player.give(event.cards, target);
					}
					// 使用次数统计在 content 执行前已入栈，故本次发动也会计入；首次成为目标时计数恰为1
					if (player.isIn() && target.isIn() && player.countAllHistory("useSkill", e => e.sourceSkill == "jlsg_renzheng" && e.targets?.includes(target)) <= 1) {
						let result = await player.chooseBool(`是否令你与${get.translation(target)}各增加1点体力上限并回复1点体力？`, get.attitude(player, target) > 0 || player.hp < target.hp).forResult();
						if (result.bool) {
							player.gainMaxHp();
							player.recover();
							target.gainMaxHp();
							target.recover();
						}
					}
				},
			},
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "support") + 1;
			},
			result: {
				player: 1,
			},
		},
	},
	jlsg_qifeng: {
		audio: "ext:极略/audio/skill:2",
		onremove: true,
		trigger: {
			player: "dying",
		},
		forced: true,
		async content(event, trigger, player) {
			await player.loseMaxHp();
			if (!player.isIn()) {
				return;
			}
			const [recover = 1, draw = 0, damage = 0] = player.getStorage(event.name, [1, 0, 0]);
			await player.recoverTo(recover);
			if (draw > 0) {
				await player.draw(draw);
			}
			if (damage > 0 && game.hasPlayer(current => current !== player)) {
				const result = await player
					.chooseTarget(`栖凤：请选择一名其他角色对其造成${damage}点火焰伤害`, true, lib.filter.notMe)
					.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "attack"))
					.forResult();
				if (result?.bool && result.targets?.length) {
					await result.targets[0].damage({
						num: damage,
						nature: "fire",
						source: player,
						nocard: true,
					});
				}
			}
		},
		ai: {
			threaten: 0.9,
			expose: 0.25,
		},
	},
	jlsg_lunce: {
		audio: "ext:极略/audio/skill:3",
		logAudio(event, player, triggername, _, costResult) {
			// 按计策类型播放语音：下策1、中策2、上策3
			const index = ["bottom", "mid", "top"].indexOf(costResult?.cost_data?.type);
			return index < 0 ? "ext:极略/audio/skill:3" : [`ext:极略/audio/skill/jlsg_lunce${index + 1}.mp3`];
		},
		trigger: {
			global: "roundStart",
		},
		filter(event, player) {
			return get.info("jlsg_lunce").lunceAvailableTypes(player).length > 0;
		},
		async cost(event, trigger, player) {
			const { lunceAvailableTypes, lunceDrawCandidates, lunceGuardAI, lunceBestPlan, lunceChoose } = get.info(event.skill);
			const types = lunceAvailableTypes(player);
			if (!types.length) {
				return;
			}
			// 本次论策的候选条件与候选效果（只抽取一次，供目标选择与后续选择共用）
			const candidates = lunceDrawCandidates(types);
			// 每个候选目标的最优计策方案，缓存起来避免 chooseTarget 重复评估同一目标
			const planCache = new Map();
			const evaluate = target => {
				if (!planCache.has(target)) {
					planCache.set(
						target,
						lunceGuardAI(() => lunceBestPlan(player, target, types, candidates))
					);
				}
				return planCache.get(target);
			};
			for (const current of game.players) {
				evaluate(current);
			}
			const chooseTarget = await player
				.chooseTarget({
					prompt: `###论策：请选择一名角色令其获得计策`,
					ai(target) {
						// AI：为所有候选目标分别计算“最优计策”的期望收益，取期望收益最高者
						const plan = get.event().planCache.get(target);
						return plan && Number.isFinite(plan.ev) ? plan.ev : -1;
					},
				})
				.set("planCache", planCache)
				.forResult();
			const [target] = chooseTarget?.bool ? chooseTarget.targets || [] : [];
			if (!target) {
				return;
			}
			const plan = evaluate(target);
			if (!plan) {
				return;
			}
			const selection = await lunceChoose(player, types, candidates.filters, candidates.contents, plan);
			if (!selection) {
				return;
			}
			event.result = {
				bool: true,
				targets: [target],
				cost_data: selection,
			};
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			const costData = event.cost_data;
			if (!target || !costData) {
				return;
			}
			const { type, filter: filterInfo, content: contentInfo } = costData;
			const { LUNCE_TYPE_NAME, lunceSkillName } = get.info(event.name);
			const typeName = LUNCE_TYPE_NAME[type];
			if (!typeName) {
				return;
			}
			const skillName = lunceSkillName(player, type);
			const skill = {
				// 展示与 AI 估算所需的静态数据，随动态技能一起序列化到其它客户端
				jlsg_lunce_extraInfo: {
					source: player,
					filterStr: filterInfo.filterStr,
					contentStr: contentInfo.contentStr,
					type,
					typeName,
					tag: filterInfo.tag || {},
					effect: contentInfo.effect,
				},
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: typeName,
				intro: {
					name: `${typeName}:${get.translation(player)}(${get.seatTranslation(player)})`,
					markcount(storage) {
						const num = Array.isArray(storage) ? storage.length : storage;
						return num || 0;
					},
					mark(dialog, storage, player, evt, skill) {
						const { filterStr, contentStr, tag } = get.info(skill).jlsg_lunce_extraInfo;
						dialog.addText(`你${filterStr}后，${contentStr}`);
						if (tag.count) {
							const num = Array.isArray(storage) ? get.translation(storage) : storage;
							dialog.addText(`计数：${num || 0}/${tag.count}`, false);
						}
					},
				},
				trigger: filterInfo.trigger,
				filter: filterInfo.filter,
				forced: true,
				popup: false,
				extraFilter: filterInfo.extraFilter,
				contentx: contentInfo.content,
				async content(event, trigger, player) {
					const info = get.info(event.name);
					const extra = info?.jlsg_lunce_extraInfo;
					if (!extra) {
						return;
					}
					// 条件未达成（例如计数尚未集满）时保留计策技能，等待下一次触发
					if (info.extraFilter && !info.extraFilter(event, trigger, player)) {
						return;
					}
					const { source, typeName } = extra;
					player.unmarkAuto("jlsg_lunce", [event.name]);
					game.log(player, "完成了", source == player ? "自己" : source, "给予的", `#g计策(${typeName})`);
					await info.contentx(event, trigger, player);
					await event.trigger("jlsg_lunce_achieve");
					player.removeSkill(event.name);
				},
			};
			game.broadcastAll(
				function (skillName, skill, typeName) {
					lib.skill[skillName] = skill;
					lib.translate[skillName] = typeName;
					lib.translate[skillName + "_info"] = "";
				},
				skillName,
				skill,
				typeName
			);
			game.log(player, "给予了", target, `#g计策(${typeName})`);
			target.markAuto("jlsg_lunce", [skillName]);
			target.addSkill(skillName);
			target.addSkill("jlsg_lunce_gAI");
		},
		// 论策（jlsg_lunce）的常量与工具方法：与 content 同级，统一通过 get.info("jlsg_lunce").xxx 访问
		/**
		 * 机制：
		 * 1. 轮次开始时，庞统选择一名角色与一种计策类型（上策/中策/下策），为该角色添加动态技能
		 *    `jlsg_lunce_<给予者playerid>_<类型>`。动态技能由「条件」与「效果」两部分组合而成，
		 *    两者都是锁定触发，条件达成后才会结算效果。
		 * 2. 同一类型同时只会存在一份计策（动态技能存在即代表该类型尚未完成），因此至多同时存在三份。
		 * 3. 持有者完成计策后结算效果，然后触发全局时机 `jlsg_lunce_achieve` ，最后移除动态技能。
		 * 4. 庞统通过子技能 `achieved` 监听该时机：加1点体力上限，并按类型修改【栖凤】的结算数值。
		 *
		 * 约束：`content` 中拼装的动态技能会被 `game.broadcastAll` 序列化后发送到其它客户端，
		 * 其中作为数据传递的函数（`filter`、`extraFilter`、`content`、`effect`）只能使用参数与引擎全局变量，
		 * 既不能引用模块作用域，也不能引用本技能对象上的属性与方法（序列化后无法解析），
		 * 因此这些函数之间存在必要的重复实现。仅在本地使用的 `easy` 估值与下列工具方法不受此限制。
		 *
		 * AI 联动：
		 * - 技能持有者（庞统）：`lunceBestPlan` 以「完成概率 × (计策效果对庞统的收益 + 完成奖励)」估值，
		 *   在候选目标与 (类型, 条件, 效果) 组合中选取期望收益最高者；
		 * - 计策持有者：`jlsg_lunce_gAI` 通过 `lunceAICardEffect` 按 `tag.need` 判定牌对触发条件的推进，
		 *   以「效果价值 × 进度系数」提升对应牌的收益；计策完成后的【策(效果)】再由 `jlsg_lunce_effect` 的 AI 钩子
		 *   影响后续的留牌与出牌取舍。
		 */
		LUNCE_TYPES: ["top", "mid", "bottom"],
		LUNCE_TYPE_NAME: { top: "上策", mid: "中策", bottom: "下策" },
		// 计策类型 -> 【栖凤】storage 下标（[回复体力, 摸牌数, 火焰伤害]）
		LUNCE_QIFENG_INDEX: { mid: 0, bottom: 1, top: 2 },
		// 计策完成给庞统的固定收益估值（1点体力上限），以及拥有〖栖凤〗时按类型强化的收益估值
		LUNCE_QIFENG_VALUE: { top: 1.2, mid: 0.8, bottom: 0.8 },
		/** 生成 `source` 给予的 `type` 类计策的技能名 */
		lunceSkillName(source, type) {
			return `jlsg_lunce_${source.playerid}_${type}`;
		},
		/**
		 * 解析计策技能名
		 * @returns {{ playerid: string, type: string } | null} 不是计策技能时返回 null
		 */
		lunceParseSkillName(name) {
			const prefix = "jlsg_lunce_";
			if (typeof name != "string" || !name.startsWith(prefix)) {
				return null;
			}
			const body = name.slice(prefix.length);
			const index = body.lastIndexOf("_");
			if (index <= 0) {
				return null;
			}
			const playerid = body.slice(0, index);
			const type = body.slice(index + 1);
			if (!playerid || !get.info("jlsg_lunce").LUNCE_TYPE_NAME[type]) {
				return null;
			}
			return { playerid, type };
		},
		/**
		 * 判断该计策是否由 `source` 给予。
		 * 不能直接用 `name.includes(playerid)`：playerid 为 1 与 11 时会互相误判。
		 */
		lunceSkillFrom(name, source) {
			const parsed = get.info("jlsg_lunce").lunceParseSkillName(name);
			return !!parsed && parsed.playerid === String(source.playerid);
		},
		/** 尚未发放的计策类型（任一未阵亡角色持有该类型计策时视为已发放，包含暂时离场/out角色） */
		lunceAvailableTypes(source) {
			const { LUNCE_TYPES, lunceSkillName } = get.info("jlsg_lunce");
			return LUNCE_TYPES.filter(type => {
				const skillName = lunceSkillName(source, type);
				return !game.players.some(current => current.getSkills(null, false, false).includes(skillName));
			});
		},
		/** 相邻两项为一组，每组随机保留一项（保持原有抽取规则） */
		lunceDrawByPair(list) {
			const result = [];
			for (let index = 0; index < list.length; index += 2) {
				result.push(list.slice(index, index + 2).randomGet());
			}
			return result;
		},
		/**
		 * 抽取本次论策的候选条件与候选效果：
		 * 每种可用类型的条件两两分组随机保留一项；效果从该类型候选中随机取三项。
		 */
		lunceDrawCandidates(types) {
			const filters = {},
				contents = {},
				{ lunceDrawByPair, lunceFilters, lunceContents } = get.info("jlsg_lunce");
			for (const type of types) {
				filters[type] = lunceDrawByPair(lunceFilters[type]);
				contents[type] = lunceContents[type].randomGets(3);
			}
			return { filters, contents };
		},
		/**
		 * 庞统获得一次计策完成时的固定收益估值
		 * - 任意角色完成计策：庞统加 1 点体力上限
		 * - 拥有〖栖凤〗时还会按计策类型强化其结算数值（上策：火焰伤害+1；中策：回复体力+1；下策：摸牌数+1）
		 */
		lunceCompleteReward(player, type) {
			let reward = 1;
			if (player.hasSkill("jlsg_qifeng")) {
				reward += get.info("jlsg_lunce").LUNCE_QIFENG_VALUE[type] || 0;
			}
			return reward;
		},
		/**
		 * 把条件自身的难度估值 `easy` 折算为完成概率权重（0~1）
		 * `easy` 越小越容易：0 → 1、1 → 0.67、2 → 0.5、4 → 0.33、10 → 0.17，非有限值按 12 处理；
		 * 目标被【乐不思蜀】/【兵粮寸断】压制时出牌或摸牌机会减少，完成概率减半。
		 */
		lunceCompleteRate(easy, target) {
			const difficulty = Number.isFinite(easy) ? Math.max(0, easy) : 12;
			let rate = 1 / (1 + difficulty * 0.5);
			if (target.hasJudge("lebu") || target.hasJudge("bingliang")) {
				rate *= 0.5;
			}
			return rate;
		},
		/**
		 * 为指定目标计算最优计策方案（类型/条件/效果及其期望收益）。
		 *
		 * 估值模型：期望收益 = 完成概率 × (计策效果对庞统的收益 + 庞统获得计策完成的奖励)
		 * - 完成概率来自条件自身的 `easy(target)` 难度（已综合目标的手牌、体力与牌价值等资源状态）；
		 * - 计策效果收益来自各效果的 `effect(target, player)`（以庞统视角的正负值）；
		 * - 同一类型下效果不影响触发难度，因此只保留该类型中对庞统收益最高的效果；
		 * - 对全部 (类型, 条件) 组合取期望收益最高者。
		 * @returns {{ type: string, filter: object, content: object, ease: number, rate: number, effect: number, reward: number, ev: number } | null}
		 */
		lunceBestPlan(player, target, types, candidates) {
			let best = null;
			const { lunceCompleteReward, lunceCompleteRate } = get.info("jlsg_lunce");
			for (const type of types) {
				const contentList = candidates.contents[type] || [];
				let content = null,
					effectValue = -Infinity;
				for (const entry of contentList) {
					const value = entry.effect(target, player) || 0;
					if (!content || value > effectValue) {
						content = entry;
						effectValue = value;
					}
				}
				if (!content) {
					continue;
				}
				const reward = lunceCompleteReward(player, type);
				for (const filter of candidates.filters[type] || []) {
					const ease = filter.easy(target);
					const rate = lunceCompleteRate(ease, target);
					const ev = rate * (effectValue + reward);
					if (!best || ev > best.ev) {
						best = { type, filter, content, ease, rate, effect: effectValue, reward, ev };
					}
				}
			}
			return best;
		},
		/**
		 * 计策 AI 估值会在 `get.effect` / `hasValueTarget` 内部递归回到〖论策〗的 AI 结算，
		 * 计算期间用标志位短路，避免重复计算与无限递归；使用 try/finally 保证异常时也能恢复。
		 */
		lunceGuardAI(func) {
			const previous = _status.jlsg_lunce_gAI;
			_status.jlsg_lunce_gAI = true;
			try {
				return func();
			} finally {
				if (previous) {
					_status.jlsg_lunce_gAI = previous;
				} else {
					delete _status.jlsg_lunce_gAI;
				}
			}
		},
		/** `easy` 的分母：手牌（或手牌与装备）中「有收益目标」的牌数 */
		lunceValueCardNum(player, position = "h") {
			return player.countCards(position, card => player.hasValueTarget(card));
		},
		/**
		 * 是否存在一张同时满足 `condition` 与「有收益目标」的牌堆牌
		 * @param {(card: any, name: string) => boolean} condition
		 */
		lunceHasValueCard(player, condition) {
			for (const name of lib.inpile) {
				const card = get.autoViewAs({ name }, "unsure");
				if (condition(card, name) && player.hasValueTarget(card)) {
					return true;
				}
			}
			return false;
		},
		/**
		 * 论策的通用选项选择
		 * @param { string } prompt
		 * @param { string[] } choiceList 展示文本
		 * @param { number } aiIndex AI 期望选择的下标，负数表示取消
		 * @returns {Promise<number | null>} 选中的下标；取消时返回 null
		 */
		async lunceChooseControl(player, prompt, choiceList, aiIndex) {
			const controls = choiceList.map((_, index) => `选项${get.cnNumber(index + 1, true)}`);
			const result = await player
				.chooseControl(controls, "cancel2")
				.set("prompt", prompt)
				.set("choiceList", choiceList)
				.set("ai", () => get.event().choice)
				.set("choice", aiIndex < 0 ? "cancel2" : aiIndex)
				.forResult();
			const index = controls.indexOf(result?.control);
			return index < 0 ? null : index;
		},
		/**
		 * 依次选择计策类型、条件与效果。
		 * 在条件处取消回到类型选择，在效果处取消回到条件选择，全部完成才返回结果。
		 * AI 直接按 `plan`（`lunceBestPlan` 给出的最优方案）选择对应选项。
		 * @returns {Promise<{ type: string, filter: object, content: object } | null>} 取消时返回 null
		 */
		async lunceChoose(player, types, filters, contents, plan) {
			const planType = plan?.type;
			const { LUNCE_TYPE_NAME, lunceChooseControl } = get.info("jlsg_lunce");
			while (true) {
				const typeIndex = await lunceChooseControl(
					player,
					"论策：选择计策类型",
					types.map(type => LUNCE_TYPE_NAME[type]),
					planType ? types.indexOf(planType) : -1
				);
				if (typeIndex == null) {
					return null;
				}
				const type = types[typeIndex];
				const typeName = LUNCE_TYPE_NAME[type];
				const needType = plan && plan.type == type;
				while (true) {
					const filterList = filters[type];
					const planFilterIndex = needType ? filterList.indexOf(plan.filter) : -1;
					if (needType && planFilterIndex < 0) {
						return null;
					}
					const filterIndex = await lunceChooseControl(
						player,
						`论策：选择计策条件<br><span style=font-size:16px>${typeName}：当你...</span>`,
						filterList.map(filter => filter.filterStr),
						planFilterIndex
					);
					if (filterIndex == null) {
						break;
					}
					const filter = filterList[filterIndex];
					while (true) {
						const contentList = contents[type];
						const planContentIndex = needType ? contentList.indexOf(plan.content) : -1;
						if (needType && planContentIndex < 0) {
							return null;
						}
						const contentIndex = await lunceChooseControl(
							player,
							`论策：选择计策效果<br><span style=font-size:16px>${typeName}：当你${filter.filterStr}...</span>`,
							contentList.map(content => content.contentStr),
							planContentIndex
						);
						if (contentIndex == null) {
							break;
						}
						return { type, filter, content: contentList[contentIndex] };
					}
				}
			}
		},
		/**
		 * 计策持有者的 AI 联动：估算一张牌对持有人所持各条计策「触发条件」的推进收益。
		 *
		 * 触发条件由 `tag.need` 描述：
		 * - `{ suit: "all" }` / `{ type2: "all" }`：记录已使用过的花色/类型，只有尚未记录的属性牌才推进计策；
		 * - `{ color/suit/name/type2: 具体值 }`：牌面属性完全匹配才推进；
		 * - `{ tag: "xxx" }`：牌带有对应 tag 才推进（可与其他条件组合，如“锦囊牌 + 造成伤害”）。
		 * 效果反馈：推进收益 = 该计策效果对持有者的价值 × 进度系数，
		 * 进度系数 = 本张牌结算后的进度 / 所需次数（没有计数的条件视为一次性触发，取固定系数 0.2），
		 * 因此效果越有价值、越接近完成，持有者越倾向于使用能推进计策的牌。
		 * @param { "player" | "target" } role `player` 统计以自己为使用者的条件，`target` 统计以自己为目标的条件
		 */
		lunceAICardEffect(card, owner, role) {
			if (_status.jlsg_lunce_gAI) {
				return;
			}
			return get.info("jlsg_lunce").lunceGuardAI(() => {
				let num = 0;
				for (const skill of owner.getStorage("jlsg_lunce")) {
					const extra = get.info(skill)?.jlsg_lunce_extraInfo;
					if (!extra) {
						continue;
					}
					const { tag = {}, effect } = extra;
					const { need = {}, count = 0 } = tag;
					const match = role == "player" ? tag.target : tag.self;
					if (!match || typeof effect != "function") {
						continue;
					}
					let record = 0,
						matched = true;
					for (const key in need) {
						const required = need[key];
						record = owner.getStorage(skill, required == "all" ? [] : 0);
						if (key == "tag") {
							if (!get.tag(card, required)) {
								matched = false;
								break;
							}
						} else if (required == "all") {
							const value = get[key](card);
							if (value === undefined || !Array.isArray(record) || record.includes(value)) {
								matched = false;
								break;
							}
						} else if (get[key](card) != required) {
							matched = false;
							break;
						}
					}
					if (!matched) {
						continue;
					}
					let factor = 0.2;
					if (count > 0) {
						const progress = Array.isArray(record) ? record.length : Number(record) || 0;
						factor = Math.min(1, (progress + 1) / count);
					}
					num += (effect(owner, owner) || 0) * factor;
				}
				return [1, num];
			});
		},
		//条件
		lunceFilters: {
			top: [
				{
					filterStr: "使用不同花色的牌各一张",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return lib.suit.includes(get.suit(event.card, player));
					},
					extraFilter(event, trigger, player) {
						// `filter` 已保证花色有效，此处只需记录并判断是否集满四种花色
						player.markAuto(event.name, [get.suit(trigger.card, player)]);
						return player.getStorage(event.name, []).length >= 4;
					},
					easy(player) {
						const suits = new Set();
						for (const suit of lib.suit) {
							suits.add(get.suit(get.autoViewAs({ name: "sha", suit }, "unsure"), player));
						}
						const num = player.countCards("h");
						return (suits.size >= 4 ? 8 : 10) / num - (num > 4 ? 2 : 0);
					},
					tag: {
						target: true,
						count: 4,
						need: {
							suit: "all",
						},
					},
				},
				{
					filterStr: "使用不同类型的牌各一张",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return get.type2(event.card, player);
					},
					extraFilter(event, trigger, player) {
						const type = get.type2(trigger.card, player);
						if (type) {
							player.markAuto(event.name, [type]);
						}
						return player.getStorage(event.name, []).length >= 3;
					},
					easy(player) {
						const types = new Set(lib.inpile.map(name => get.type2(name, player)));
						if (types.size == 3) {
							return 8 / player.countCards("hs") - (player.countCards("h") > 4 ? 2 : 0);
						}
						return 10 / player.countCards("h") + (player.countCards("h") > 4 ? 2 : 0);
					},
					tag: {
						target: true,
						count: 3,
						need: {
							type2: "all",
						},
					},
				},
				{
					filterStr: "获得技能",
					trigger: {
						player: "changeSkillsAfter",
					},
					filter(event, player) {
						return (event.addSkill?.length || 0) > 0;
					},
					easy(player) {
						for (const skill of player.getSkills()) {
							const info = get.info(skill);
							if (!info) {
								continue;
							}
							if (info.gainSkill) {
								return 2;
							}
							if (info.dutySkill || info.juexingji || info.xinadingji) {
								return 8;
							}
						}
						return 10;
					},
				},
				{
					filterStr: "失去技能",
					trigger: {
						player: "changeSkillsAfter",
					},
					filter(event, player) {
						return (event.removeSkill?.length || 0) > 0;
					},
					easy(player) {
						for (const skill of player.getSkills()) {
							const info = get.info(skill);
							if (!info) {
								continue;
							}
							if (info.removeSkill) {
								return 2;
							}
							if (info.dutySkill || info.limited || info.juexingji || info.xinadingji) {
								return 8;
							}
						}
						return 10;
					},
				},
				{
					filterStr: "令一名角色进入濒死状态",
					trigger: {
						source: "dying",
					},
					easy(player) {
						const targets = game
							.filterPlayer(current => current != player)
							.sortBySeat(player)
							.filter(current => current.isMinHp());
						for (const target of targets) {
							for (const name of lib.inpile) {
								const card = get.autoViewAs({ name }, "unsure");
								if (get.tag(card, "damage") && player.canUse(card, target) && get.effect(target, card, player, player) > 0) {
									return target.hp * (target.countCards("h") + 0.5);
								}
							}
						}
						return 5;
					},
					tag: {
						target: true,
						need: {
							tag: "damage",
						},
					},
				},
				{
					filterStr: "进入濒死状态",
					trigger: {
						player: "dying",
					},
					easy(player) {
						return player.hp * (player.countCards("h") + 0.5);
					},
					tag: {
						self: true,
						need: {
							tag: "damage",
						},
					},
				},
			],
			mid: [
				{
					filterStr: "使用两张黑桃牌",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return get.suit(event.card, player) == "spade";
					},
					extraFilter(event, trigger, player) {
						const storage = player.getStorage(event.name, 0) + 1;
						player.setStorage(event.name, storage, true);
						return storage >= 2;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player, "hs");
						if (get.suit({ name: "sha", suit: "spade" }, player) != "spade") {
							return 6 / num;
						}
						return 5 / num;
					},
					tag: {
						target: true,
						count: 2,
						need: {
							suit: "spade",
						},
					},
				},
				{
					filterStr: "使用两张红桃牌",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return get.suit(event.card, player) == "heart";
					},
					extraFilter(event, trigger, player) {
						const storage = player.getStorage(event.name, 0) + 1;
						player.setStorage(event.name, storage, true);
						return storage >= 2;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						if (get.suit({ name: "sha", suit: "heart" }, player) != "heart") {
							return 6 / num;
						}
						return 5 / num;
					},
					tag: {
						target: true,
						count: 2,
						need: {
							suit: "heart",
						},
					},
				},
				{
					filterStr: "使用杀造成2点伤害",
					trigger: {
						source: "damageSource",
					},
					filter(event) {
						return event.card?.name == "sha" && event.num > 0;
					},
					extraFilter(event, trigger, player) {
						const storage = player.getStorage(event.name, 0) + trigger.num;
						player.setStorage(event.name, storage, true);
						return storage >= 2;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (player.hasValueTarget("sha") ? 3.8 : 4.8) / num;
					},
					tag: {
						target: true,
						count: 2,
						need: {
							name: "sha",
						},
					},
				},
				{
					filterStr: "使用锦囊牌造成2点伤害",
					trigger: {
						source: "damageSource",
					},
					filter(event, player) {
						return event.card && get.type2(event.card, player) == "trick" && event.num > 0;
					},
					extraFilter(event, trigger, player) {
						const storage = player.getStorage(event.name, 0) + trigger.num;
						player.setStorage(event.name, storage, true);
						return storage >= 2;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						const usable = get.info("jlsg_lunce").lunceHasValueCard(player, (card, name) => get.type2(name, player) == "trick" && get.tag(card, "damage"));
						return (usable ? 3.8 : 4.8) / num;
					},
					tag: {
						target: true,
						count: 2,
						need: {
							type2: "trick",
							tag: "damage",
						},
					},
				},
				{
					filterStr: "造成2点属性伤害",
					trigger: {
						source: "damageSource",
					},
					filter(event) {
						return game.hasNature(event);
					},
					extraFilter(event, trigger, player) {
						const storage = player.getStorage(event.name, 0) + trigger.num;
						player.setStorage(event.name, storage, true);
						return storage >= 2;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (get.info("jlsg_lunce").lunceHasValueCard(player, card => get.tag(card, "natureDamage")) ? 3.5 : 4.5) / num;
					},
					tag: {
						target: true,
						count: 2,
						need: {
							tag: "natureDamage",
						},
					},
				},
				{
					filterStr: "回复2点体力",
					trigger: {
						player: "recoverAfter",
					},
					filter(event) {
						return event.num > 0;
					},
					extraFilter(event, trigger, player) {
						const storage = player.getStorage(event.name, 0) + trigger.num;
						player.setStorage(event.name, storage, true);
						return storage >= 2;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (player.isDamaged() && get.info("jlsg_lunce").lunceHasValueCard(player, card => get.tag(card, "recover")) ? 3 : 4) / num;
					},
					tag: {
						self: true,
						count: 2,
						need: {
							tag: "recover",
						},
					},
				},
			],
			bottom: [
				{
					filterStr: "使用黑色牌",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return get.color(event.card, player) == "black";
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (get.info("jlsg_lunce").lunceHasValueCard(player, card => get.color(card, player) == "black") ? 2 : 3) / num;
					},
					tag: {
						target: true,
						count: 1,
						need: {
							color: "black",
						},
					},
				},
				{
					filterStr: "使用红色牌",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return get.color(event.card, player) == "red";
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (get.info("jlsg_lunce").lunceHasValueCard(player, card => get.color(card, player) == "red") ? 2 : 3) / num;
					},
					tag: {
						target: true,
						count: 1,
						need: {
							color: "red",
						},
					},
				},
				{
					filterStr: "使用杀",
					trigger: {
						player: "useCardAfter",
					},
					filter(event) {
						return event.card.name == "sha";
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (player.hasValueTarget(get.autoViewAs({ name: "sha" }, "unsure")) ? 2 : 3) / num;
					},
					tag: {
						target: true,
						count: 1,
						need: {
							name: "sha",
						},
					},
				},
				{
					filterStr: "使用锦囊牌",
					trigger: {
						player: "useCardAfter",
					},
					filter(event, player) {
						return get.type2(event.card, player) == "trick";
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (get.info("jlsg_lunce").lunceHasValueCard(player, (card, name) => get.type2(name, player) == "trick") ? 2 : 3) / num;
					},
					tag: {
						target: true,
						count: 1,
						need: {
							type2: "trick",
						},
					},
				},
				{
					filterStr: "造成伤害",
					trigger: {
						source: "damageSource",
					},
					filter(event) {
						return event.num > 0;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (get.info("jlsg_lunce").lunceHasValueCard(player, card => get.tag(card, "damage")) ? 2.5 : 3.5) / num;
					},
					tag: {
						target: true,
						count: 1,
						need: {
							tag: "damage",
						},
					},
				},
				{
					filterStr: "回复体力",
					trigger: {
						player: "recoverAfter",
					},
					filter(event) {
						return event.num > 0;
					},
					easy(player) {
						const num = get.info("jlsg_lunce").lunceValueCardNum(player);
						return (player.isDamaged() && get.info("jlsg_lunce").lunceHasValueCard(player, card => get.tag(card, "recover")) ? 2 : 3) / num;
					},
					tag: {
						self: true,
						count: 1,
						need: {
							tag: "recover",
						},
					},
				},
			],
		},
		//效果
		lunceContents: {
			top: [
				{
					contentStr: "获得一个同势力武将技能",
					async content(event, trigger, player) {
						const group = player.group;
						const allList = lib.jlsg.characterList.slice(0).randomSort();
						for (const name of allList) {
							if (name.includes("zuoci") || name.includes("xushao") || name.startsWith("jlsgsoul_sp_") || name.startsWith("jlsgsy_")) {
								continue;
							}
							if (get.character(name, 1) != group) {
								continue;
							}
							const skills = (get.character(name)?.skills || []).filter(skill => !lib.jlsg.skillDisabled(skill, player));
							if (!skills.length) {
								continue;
							}
							await player.addSkills(skills.randomGet());
							break;
						}
					},
					effect(player, viewer) {
						return get.sgnAttitude(viewer, player) * 2;
					},
				},
				{
					contentStr: "获得1点体力上限并回复1点体力",
					async content(event, trigger, player) {
						await player.gainMaxHp(1);
						await player.recover(1);
					},
					effect(player, viewer) {
						// 回复体力（已受伤才有收益）+ 1点体力上限的固定收益
						return get.recoverEffect(player, player, viewer) + get.sgnAttitude(viewer, player);
					},
				},
				{
					contentStr: "随机失去一个技能",
					async content(event, trigger, player) {
						const skills = player.getSkills(null, false, false).filter(skill => {
							const info = get.info(skill);
							return info && !lib.filter.skillDisabled(skill) && !info.charlotte;
						});
						if (skills.length) {
							await player.removeSkills(skills.randomGet());
						} else {
							game.log(player, "没有技能了");
						}
					},
					effect(player, viewer) {
						return -get.sgnAttitude(viewer, player) * 2;
					},
				},
				{
					contentStr: "弃置所有牌",
					async content(event, trigger, player) {
						const cards = player.getDiscardableCards(player, "he");
						if (cards.length) {
							await player.chooseToDiscard({
								position: "he",
								selectCard: [cards.length, cards.length],
								forced: true,
							});
						}
					},
					effect(player, viewer) {
						return -player.countDiscardableCards(player, "he") * get.sgnAttitude(viewer, player);
					},
				},
			],
			mid: [
				{
					contentStr: "摸牌数+1",
					async content(event, trigger, player) {
						if (!player.hasSkill("jlsg_lunce_effect")) {
							player.addSkill("jlsg_lunce_effect");
						}
						const storage = player.getStorage("jlsg_lunce_effect", { draw: 0, sha: 0 });
						storage.draw++;
						player.setStorage("jlsg_lunce_effect", storage, true);
					},
					effect(player, viewer) {
						return get.sgnAttitude(viewer, player);
					},
				},
				{
					contentStr: "使用杀次数上限+1",
					async content(event, trigger, player) {
						if (!player.hasSkill("jlsg_lunce_effect")) {
							player.addSkill("jlsg_lunce_effect");
						}
						const storage = player.getStorage("jlsg_lunce_effect", { draw: 0, sha: 0 });
						storage.sha++;
						player.setStorage("jlsg_lunce_effect", storage, true);
					},
					effect(player, viewer) {
						return get.sgnAttitude(viewer, player) * 0.8;
					},
				},
				{
					contentStr: "翻面",
					async content(event, trigger, player) {
						await player.turnOver();
					},
					effect(player, viewer) {
						// 已翻面时翻回为有利；未翻面时被翻面会跳过下一回合，对持有者不利
						return get.sgnAttitude(viewer, player) * (player.isTurnedOver() ? 1 : -1);
					},
				},
				{
					contentStr: "减1点体力上限",
					async content(event, trigger, player) {
						await player.loseMaxHp(1);
					},
					effect(player, viewer) {
						// 减体力上限对持有者不利：庞统视角下对友方为负收益、对敌方为正收益
						return -get.sgnAttitude(viewer, player) * 3;
					},
				},
			],
			bottom: [
				{
					contentStr: "摸两张牌",
					async content(event, trigger, player) {
						await player.draw(2);
					},
					effect(player, viewer) {
						return get.effect(player, { name: "draw" }, player, viewer) * 1.5;
					},
				},
				{
					contentStr: "回复1点体力",
					async content(event, trigger, player) {
						await player.recover(1);
					},
					effect(player, viewer) {
						return get.recoverEffect(player, player, viewer);
					},
				},
				{
					contentStr: "随机弃置两张牌",
					async content(event, trigger, player) {
						const cards = player.getDiscardableCards(player, "he");
						if (cards.length) {
							await player.discard(cards.randomGets(2));
						}
					},
					effect(player, viewer) {
						const num = Math.min(2, player.countDiscardableCards(player, "he"));
						return -num * get.sgnAttitude(viewer, player);
					},
				},
				{
					contentStr: "受到1点无来源火焰伤害",
					async content(event, trigger, player) {
						await player.damage({
							num: 1,
							nature: "fire",
							nosource: true,
							nocard: true,
						});
					},
					effect(player, viewer) {
						return get.damageEffect(player, player, viewer, "fire");
					},
				},
			],
		},
		group: "jlsg_lunce_achieved",
		subSkill: {
			achieved: {
				sourceSkill: "jlsg_lunce",
				trigger: {
					global: "jlsg_lunce_achieve",
				},
				filter(event, player) {
					return get.info("jlsg_lunce").lunceSkillFrom(event.name, player);
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					await player.gainMaxHp(1);
					if (!player.hasSkill("jlsg_qifeng")) {
						return;
					}
					const parsed = get.info("jlsg_lunce").lunceParseSkillName(trigger.name);
					if (!parsed) {
						console.warn(`论策完成触发时机节点异常，trigger.name:${trigger.name}`);
						return;
					}
					const storage = player.getStorage("jlsg_qifeng", [1, 0, 0]);
					storage[get.info("jlsg_lunce").LUNCE_QIFENG_INDEX[parsed.type]]++;
					player.setStorage("jlsg_qifeng", storage, true);
					game.log(player, "修改了", "#g【栖凤】");
				},
			},
			effect: {
				sourceSkill: "jlsg_lunce",
				charlotte: true,
				init(player, skill) {
					player.setStorage(skill, { draw: 0, sha: 0 }, true);
				},
				onremove: true,
				mark: true,
				marktext: "策",
				intro: {
					name: "策(效果)",
					content(storage, player) {
						const { draw, sha } = player.getStorage("jlsg_lunce_effect", { draw: 0, sha: 0 });
						return `额定摸牌数+${draw}<br>使用杀次数上限+${sha}`;
					},
				},
				mod: {
					cardUsable(card, player, num) {
						if (get.name(card, player) != "sha") {
							return;
						}
						return num + (player.getStorage("jlsg_lunce_effect", { sha: 0 })?.sha || 0);
					},
					// 计策完成后的效果反馈：持有者感知【策(效果)】的加成并据此调整后续用牌策略
					// - 使用杀次数上限+X：提高【杀】的出牌优先级与留牌价值，抵消同名杀“边际价值递减”的默认估值
					// - 摸牌数+X：每回合手牌补给更充足，略微提高伤害牌的出牌优先级，更积极地把手牌转化为进攻
					aiOrder(player, card, num) {
						if (num <= 0) {
							return num;
						}
						const storage = player.getStorage("jlsg_lunce_effect", { draw: 0, sha: 0 });
						const name = get.name(card, player);
						if (name == "sha" && storage.sha > 0) {
							return num + storage.sha * 0.8;
						}
						if (storage.draw > 0 && get.tag(card, "damage")) {
							return num + storage.draw * 0.3;
						}
					},
					aiValue(player, card, num) {
						if (num <= 0) {
							return num;
						}
						const sha = player.getStorage("jlsg_lunce_effect", { sha: 0 })?.sha || 0;
						if (sha > 0 && get.name(card, player) == "sha") {
							return num + sha * 1.5;
						}
					},
					aiUseful(player, card, num) {
						if (num <= 0) {
							return num;
						}
						const sha = player.getStorage("jlsg_lunce_effect", { sha: 0 })?.sha || 0;
						if (sha > 0 && get.name(card, player) == "sha") {
							return num + sha * 1.5;
						}
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					if (event.numFixed) {
						return false;
					}
					return player.getStorage("jlsg_lunce_effect", { draw: 0 }).draw >= 1;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.getStorage("jlsg_lunce_effect", { draw: 0 }).draw;
				},
			},
			gAI: {
				sourceSkill: "jlsg_lunce",
				charlotte: true,
				ai: {
					effect: {
						player(card, player, target) {
							return get.info("jlsg_lunce").lunceAICardEffect(card, player, "player");
						},
						target(card, player, target) {
							return get.info("jlsg_lunce").lunceAICardEffect(card, target, "target");
						},
					},
				},
			},
		},
		ai: {
			threaten: 1.1,
			expose: 0.25,
		},
	},
	jlsg_qianyuan: {
		unique: true,
		init(player) {
			player.setStorage(
				"jlsg_qianyuan",
				{
					damage: false,
					loseHp: false,
					loseMaxHp: false,
					discard: false,
					removeSkill: false,
					disableSkill: false,
					link: false,
					turnOver: false,
					record: {},
				},
				true
			);
		},
		mark: true,
		marktext: "渊",
		intro: {
			name: "潜渊",
			markcount(storage, player) {
				let num = Object.keys(storage).filter(i => {
					if (storage.record[i] === false) {
						return false;
					}
					return storage[i] === true;
				}).length;
				return num;
			},
			mark(dialog, storage, player) {
				const addNewRow = lib.element.dialog.addNewRow.bind(dialog);
				if (get.is.phoneLayout()) {
					dialog.classList.add("fullheight");
				}
				dialog.css({ width: "20%" });
				let list = Object.keys(storage),
					map = {
						damage: "受到伤害",
						loseHp: "失去体力",
						loseMaxHp: "减体力上限",
						discard: "弃置牌",
						removeSkill: "失去技能",
						disableSkill: "失效技能",
						link: "横置",
						turnOver: "翻面",
					},
					itemContainerCss = { height: "20px" };
				for (let i = 0; i < 8; i++) {
					let info = list[i];
					let list2 = [
						{ item: map[info], ratio: 0.8, itemContainerCss },
						{
							item: typeof storage.record[info] == "number" ? storage.record[info].toString() : storage.record[info] === false ? "空" : "是",
							ratio: 0.5,
							itemContainerCss,
						},
					];
					if (!storage[info]) {
						list2[1].item = "未触发";
					}
					addNewRow(...list2);
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["damageBefore", "loseHpBefore", "loseMaxHpBefore", "loseBegin", "changeSkillsBefore", "linkBefore", "turnOverBefore", "disableSkillBefore"],
		},
		filter(event, player) {
			let storage = player.storage.jlsg_qianyuan,
				key = lib.jlsg.debuffSkill.translate[event.name];
			let bool1 = lib.jlsg.debuffSkill.getInfo(event, player, key).bool,
				bool2 = true;
			if (storage[key] === true) {
				let used = player.getHistory("useSkill", evt => {
					if (evt.skill != "jlsg_qianyuan") {
						return false;
					}
					return evt.event.jlsg_qianyuan;
				});
				bool2 = used.length < game.countPlayer();
			}
			return storage && key in storage && bool1 && bool2;
		},
		prompt(event, player) {
			let str = "潜渊:是否将此次负面效果";
			let key = lib.jlsg.debuffSkill.translate[event.name];
			let translation = lib.jlsg.debuffSkill.getInfo(event, player, key).str;
			str += `<span class='yellowtext'>${translation}</span>`;
			if (player.storage.jlsg_qianyuan[key] === false) {
				str += "无效？";
			} else {
				str += "转换？";
			}
			return str;
		},
		prompt2(event, player) {
			let storage = player.storage.jlsg_qianyuan,
				key = lib.jlsg.debuffSkill.translate[event.name],
				num1 = 0,
				num2 = game.countPlayer();
			if (storage[key] === true) {
				num1 = player.getHistory("useSkill", evt => {
					if (evt.skill != "jlsg_qianyuan") {
						return false;
					}
					return evt.event.jlsg_qianyuan;
				}).length;
				return `<span class='center text'>已转化次数（${num1}/${num2}） </span>`;
			}
		},
		check(event, player) {
			//@.修改
			const key = lib.jlsg.debuffSkill.translate[event.name];
			if (player.storage.jlsg_qianyuan[key] === false) {
				return true;
			}
			const num1 = player.getHistory("useSkill", evt => {
				if (evt.skill != "jlsg_qianyuan") {
					return false;
				}
				return evt.event.jlsg_qianyuan;
			}).length;
			const num2 = game.countPlayer();
			let num3 = 0;
			if (key == "damage") {
				num3 = 3;
			} else if (key == "loseHp") {
				num3 = 3;
			} else if (key == "loseMaxHp") {
				num3 = 5;
			} else if (key == "discard") {
				let least = player.storage.jlsg_hualong_effect,
					card = lib.jlsg.debuffSkill.getInfo(event, player).num;
				if (least && least > player.countCards("h") - card) {
					num3 = 2;
				} else {
					num3 = card + 1;
				}
			} else if (key == "removeSkill") {
				num3 = 6;
			} else if (key == "disableSkill") {
				num3 = 2.5;
			} else if (key == "link") {
				num3 = 1;
			} else if (key == "turnOver") {
				if (player.isTurnedOver()) {
					num3 = 0;
				} else {
					num3 = 4;
				}
			}
			if (num2 - num1 > 2) {
				if (num3 >= 2) {
					return true;
				}
				return false;
			} else if (num2 - num1 > 0 && num2 - num1 <= 2) {
				if (num3 >= 3) {
					return true;
				}
				return false;
			}
			return true;
		},
		async content(event, trigger, player) {
			let key = lib.jlsg.debuffSkill.translate[trigger.name];
			const { num, nature, str } = lib.jlsg.debuffSkill.getInfo(trigger, player, key);
			if (trigger.name == "changeSkills") {
				trigger.removeSkill = [];
			} else if (trigger.name == "lose") {
				trigger.cards = trigger.cards.filter(card => {
					if (get.owner(card) == player) {
						return false;
					}
					return !["h", "e"].includes(get.position(card));
				});
				if (!trigger.cards.length) {
					trigger.cancel();
				}
			} else {
				trigger.cancel();
			}
			if (player.storage.jlsg_qianyuan[key] === true) {
				event.getParent().jlsg_qianyuan = true;
				await lib.jlsg.debuffSkill.transfer(trigger, player, key, num, nature);
			} else {
				player.storage.jlsg_qianyuan[key] = true;
				game.log(player, "取消了", `#y${str}`);
				player.storage.jlsg_qianyuan.record[key] = num;
			}
			player.markSkill("jlsg_qianyuan");
		},
		ai: {
			//@.修改
			effect: {
				target(card, player, target) {
					if (card.name == "tiesuo" && target.storage.jlsg_qianyuan.link === false) {
						return [0, 1];
					}
					if ((card.name == "shunshou" || card.name == "guohe") && target.storage.jlsg_qianyuan.discard === false) {
						return [0, 1];
					}
					if (get.tag(card, "damage") && target.storage.jlsg_qianyuan.damage === false && target.hasFriend()) {
						return [0, 1];
					}
				},
			},
		},
	},
	jlsg_hualong: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			if (!player.storage.jlsg_qianyuan) {
				return false;
			}
			let num = Object.keys(player.storage.jlsg_qianyuan).filter(i => {
				if (player.storage.jlsg_qianyuan.record[i] === false) {
					return false;
				}
				return player.storage.jlsg_qianyuan[i] === true;
			}).length;
			return num > 0;
		},
		async cost(event, trigger, player) {
			let list = Object.keys(player.storage.jlsg_qianyuan).filter(i => {
				if (player.storage.jlsg_qianyuan.record[i] === false) {
					return false;
				}
				return player.storage.jlsg_qianyuan[i] === true;
			});
			let str = `###化龙:选择一名其他角色，令其受到以下负面效果，然后将你的各项属性和最小手牌数改为${list.length + (player.storage.jlsg_hualong_effect ?? 0)}###`;
			for (let i of list) {
				if (player.storage.jlsg_qianyuan.record[i] !== false) {
					str += `${lib.jlsg.debuffSkill.getInfo(null, player, i, list.length).str}<br>`;
				}
			}
			event.result = await player
				.chooseTarget(str, (card, player, target) => target != player)
				.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt"))
				.forResult();
			if (event.result?.bool) {
				event.result.cost_data = list;
			}
		},
		async content(event, trigger, player) {
			const target = event.targets[0],
				list = event.cost_data;
			for (let key of list) {
				//全额返还
				//let number = player.storage.jlsg_qianyuan.record[key];
				if (player.storage.jlsg_qianyuan.record[key] === false) {
					continue;
				}
				let number = list.length;
				// 化龙弃置标记后须同步复位记录状态，否则该负面效果永久被视为“已记录”，潜渊无法再获得新标记
				player.storage.jlsg_qianyuan[key] = false;
				player.storage.jlsg_qianyuan.record[key] = false;
				player.markSkill("jlsg_qianyuan");
				if (!target.isIn()) {
					continue;
				}
				if (key == "damage") {
					await target.damage(number);
				} else if (key == "loseHp") {
					await target.loseHp(number);
				} else if (key == "loseMaxHp") {
					await target.loseMaxHp(number);
				} else if (key == "discard") {
					await target.discard(target.getDiscardableCards(target, "he").randomGets(number));
				} else if (key == "removeSkill") {
					await target.removeSkills(
						target
							.getSkills(null, false, false)
							.filter(skill => !lib.filter.skillDisabled(skill))
							.randomGets(number)
					);
				} else if (key == "disableSkill") {
					target.tempBanSkill(
						target
							.getSkills(null, false, false)
							?.filter(sk => !lib.skill[sk]?.charlotte && !lib.skill[sk]?.persevereSkill)
							?.randomGets(number),
						"phaseEnd"
					);
				} else if (key == "link") {
					await target.link();
				} else if (key == "turnOver") {
					await target.turnOver();
				}
			}
			target.update();
			if (!player.storage.jlsg_hualong_effect) {
				player.setStorage("jlsg_hualong_effect", 0, true);
			}
			player.setStorage("jlsg_hualong_effect", player.storage.jlsg_hualong_effect + list.length, true);
			player.maxHp = player.storage.jlsg_hualong_effect;
			player.hp = player.storage.jlsg_hualong_effect;
			player.update();
			await player.addSkill("jlsg_hualong_effect");
		},
		subSkill: {
			effect: {
				mark: true,
				marktext: "化",
				intro: {
					content(storage, player) {
						if (!storage) {
							return "";
						} else {
							return `使用牌次数上限最低为${storage}<br>
													摸牌阶段额定摸牌数改为${storage}<br>
													当手牌数低于${storage}时，将手牌摸至${storage}<br>
													攻击范围最低为${storage}`;
						}
					},
				},
				mod: {
					cardUsable(card, player, num) {
						if (!player.storage.jlsg_hualong_effect) {
							return;
						}
						let usable = get.info(card).usable;
						if (typeof usable == "function") {
							usable = usable(card, player);
						}
						usable = Math.max(num, usable || 0);
						if (usable < player.storage.jlsg_hualong_effect) {
							return player.storage.jlsg_hualong_effect;
						}
					},
					attackRange(player, num) {
						if (!player.storage.jlsg_hualong_effect) {
							return;
						}
						if (num < player.storage.jlsg_hualong_effect) {
							return player.storage.jlsg_hualong_effect;
						}
					},
				},
				trigger: {
					player: ["loseAfter", "phaseDrawBegin2"],
					global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				filter(event, player, name) {
					if (!player.storage.jlsg_hualong_effect) {
						return false;
					}
					if (name == "phaseDrawBegin2") {
						return !event.numFixed;
					}
					let evt = event.getl(player);
					if (!evt || !evt.hs || evt.hs.length == 0 || player.countCards("h") >= player.storage.jlsg_hualong_effect) {
						return false;
					}
					evt = event.getParent("jlsg_hualong_effect");
					if (evt && evt.name == "jlsg_hualong_effect") {
						return false;
					}
					return player.countCards("h") < player.storage.jlsg_hualong_effect;
				},
				logv: false,
				popup: false,
				forced: true,
				charlotte: true,
				async content(event, trigger, player) {
					let num = player.storage.jlsg_hualong_effect - player.countCards("h");
					if (event.triggername == "phaseDrawBegin2") {
						trigger.num = player.storage.jlsg_hualong_effect;
					} else {
						await player.draw(num);
					}
				},
				sub: true,
				sourceSkill: "jlsg_hualong",
			},
		},
		ai: {
			combo: "jlsg_qianyuan",
		},
	},
	jlsg_zhuxing: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		usable: 2,
		trigger: {
			global: "useCard",
		},
		filter(event) {
			const card = event.card;
			if (!["basic", "trick"].includes(get.type(card, null, false))) {
				return false;
			}
			if (lib.card[card.name]?.notarget || !lib.card[card.name]?.enable) {
				return false;
			}
			return get.is.ordinaryCard(card);
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###逐星：是否将${get.translation(trigger.card)}置于一名角色的武将牌上称为“逐星”牌###然后你可以令此牌无效`)
				.set("ai", target => {
					return target.playerid == get.event().choice;
				})
				.set(
					"choice",
					(function () {
						if (!player.countExpansions("jlsg_zhuxing")) {
							return player.playerid;
						}
						const targets = game.filterPlayer().reduce((list, current) => {
							let effect = get.effect(current, trigger.card, player, player);
							list[current.playerid] ??= effect;
							return list;
						}, {});
						const num = Math.max(...Object.values(targets));
						return Object.keys(targets).find(i => targets[i] == num);
					})()
				)
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			await target.addToExpansion(trigger.cards, "gain2").set("gaintag", ["jlsg_zhuxing"]);
			const result = await player
				.chooseBool(`###逐星：是否令${get.translation(trigger.card)}无效？###${get.translation(trigger.targets)}`)
				.set("ai", (event, player) => {
					const trigger = event.getTrigger();
					const card = trigger.card,
						targets = trigger.targets;
					let eff = targets.reduce((num, target) => num + get.effect(target, card, trigger.player, player), 0);
					return eff <= 0;
				})
				.forResult();
			if (result.bool) {
				game.log(player, "取消了", trigger.card);
				trigger.targets.length = 0;
				trigger.all_excluded = true;
			}
		},
		group: ["jlsg_zhuxing_begin"],
		subSkill: {
			begin: {
				audio: "jlsg_zhuxing",
				trigger: {
					global: "phaseBegin",
				},
				filter(event, player) {
					if (!event.player.countExpansions("jlsg_zhuxing")) {
						return false;
					}
					return event.player.getExpansions("jlsg_zhuxing").some(card => {
						if (lib.card[card.name]?.notarget || !lib.card[card.name]?.enable) {
							return false;
						}
						return lib.jlsg.canUse(player, card, event.player, false, false);
					});
				},
				prompt(event, player) {
					return `逐星：是否对${get.translation(event.player)}依次使用“逐星”牌？`;
				},
				prompt2(event, player) {
					const cards = event.player
						.getExpansions("jlsg_zhuxing")
						.reverse()
						.filter(card => {
							if (lib.card[card.name]?.notarget || !lib.card[card.name]?.enable) {
								return false;
							}
							return lib.jlsg.canUse(player, card, event.player, false, false);
						});
					return `${get.translation(cards)}`;
				},
				check(event, player) {
					const cards = event.player
						.getExpansions("jlsg_zhuxing")
						.reverse()
						.filter(card => {
							if (lib.card[card.name]?.notarget || !lib.card[card.name]?.enable) {
								return false;
							}
							return lib.jlsg.canUse(player, card, event.player, false, false);
						});
					let eff = cards.reduce((num, card) => num + get.effect(event.player, get.autoViewAs(card, []), player, player), 0);
					return eff > 0;
				},
				logTarget: "player",
				async content(event, trigger, player) {
					const cards = trigger.player.getExpansions("jlsg_zhuxing").reverse();
					for (let card of cards) {
						if (!player.isIn() || !trigger.player.isIn()) {
							break;
						}
						if (lib.card[card.name]?.notarget || !lib.card[card.name]?.enable) {
							continue;
						} else if (!lib.jlsg.canUse(player, card, trigger.player, false, false)) {
							continue;
						}
						const [suit, number, name, nature] = get.cardInfo(card);
						const cardx = get.autoViewAs({ name, number, suit, nature }, []);
						await player.useCard(cardx, trigger.player, false);
					}
				},
			},
		},
	},
	jlsg_lingze: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["phaseUseBegin", "damageBegin2"],
		},
		filter(event, player) {
			return event.player.countExpansions("jlsg_zhuxing");
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseButton([`灵泽：是否将其中一张“逐星”牌置于牌堆顶，令${get.translation(trigger.player)}进行许愿？`, trigger.player.getExpansions("jlsg_zhuxing")])
				.set("ai", button => {
					const card = button.link,
						player = get.player(),
						target = get.event().getTrigger().player;
					if (get.attitude(player, target) < 0) {
						return 0;
					} else if (get.effect(target, card, player, player) <= 0) {
						return 114514;
					}
					return 50 - get.effect(target, card, player, player);
				})
				.forResult();
			event.result = { bool: result?.bool, cards: result?.links, targets: [trigger.player] };
		},
		async content(event, trigger, player) {
			const { createTempCard } = lib.jlsg;
			const { cardListContent, processContent, getEffects, typeSkills } = get.info(event.name);
			game.log(player, "将", event.cards, "置于了牌堆顶");
			trigger.player.$throw(event.cards, 1000);
			await game.cardsGotoPile(event.cards, "insert");
			if (!trigger.player.countExpansions("jlsg_zhuxing")) {
				trigger.player.unmarkSkill("jlsg_zhuxing");
			}
			const topCards = event.cards.filter(card => get.position(card) == "c");
			if (topCards.length) {
				game.addCardKnower(topCards, "everyone");
			}
			const list = ["选项一", "选项二", "选项三", "cancel2"],
				typeList = ["征伐（额外获得一张随机类型的临时【杀】）", "宁息（额外获得一张临时【桃】）", "混沌（额外获得一张随机临时牌）"];
			const typeChoose = await trigger.player
				.chooseControl(list)
				.set("choiceList", typeList)
				.set("prompt", "灵泽：请选择一个命运")
				.set("ai", (event, player) => {
					const LZ_AI = get.info(event.name).LZ_AI;
					return LZ_AI.pickType(LZ_AI.ctx(player, event.getTrigger()));
				})
				.forResult();
			if (typeChoose.control != "cancel2") {
				let name, type;
				switch (typeChoose.index) {
					case 0:
						name = "sha";
						type = "征伐";
						break;
					case 1:
						name = "tao";
						type = "宁息";
						break;
					case 2:
						name = null;
						type = "混沌";
						break;
				}
				let record = Object.keys(getEffects[type])
						.randomGets(3)
						.map(i => get.copy(getEffects[type][i])),
					card = createTempCard(name);
				game.log(trigger.player, "选择了", `#g${type}`);
				if (card) {
					await trigger.player.gain({ cards: [card], animate: "gain2" });
				}
				//手动添加“随机技能”选项
				if (event.getRand() < 0.5) {
					const skills = get
						.gainableSkills((info, skill, character) => !lib.jlsg.skillDisabled(skill, trigger.player))
						.filter(skill => {
							let translation = lib.translate[skill];
							return typeSkills[type].includes(translation);
						})
						.randomGets(2);
					if (skills.length) {
						record[2] = {
							str: "获得随机两个技能",
							key: { skills },
							prompt(key) {
								return `获得${key.skills.map(i => get.poptip(i)).join("、")}`;
							},
							async content(event, trigger, player) {
								await player.addSkills(event.key.skills);
							},
						};
					}
				}
				for (let i in record) {
					const info = record[i];
					if (!info.prompt) {
						info.prompt = info.str;
					} else if (typeof info.prompt == "function") {
						info.prompt = info.prompt(info.key);
					}
				}
				const effectChoose = await trigger.player
					.chooseControl(list)
					.set(
						"choiceList",
						record.map(i => i.prompt)
					)
					.set("ai", () => {
						const { choice, controls } = get.event();
						if (typeof choice === "number") {
							console.log(choice);
							return choice;
						}
						return controls.randomGet();
					})
					.set(
						"choice",
						(function () {
							const LZ_AI = get.info(event.name).LZ_AI;
							return LZ_AI.pickEffect(record, LZ_AI.ctx(player, trigger));
						})()
					)
					.forResult();
				if (effectChoose.control != "cancel2") {
					const { str, prompt, key, cardList, content } = record[list.indexOf(effectChoose.control)];
					game.log(trigger.player, "获得的效果为", `#r${get.plainText(str)}`);
					const next = game.createEvent("jlsg_lingze_xuyuan", false);
					next.player = trigger.player;
					next.prompt = prompt;
					next.key = key;
					if (cardList) {
						next.cardList = cardList;
						next.setContent(cardListContent);
					} else if (typeof content != "function") {
						next.process = content;
						next.setContent(processContent);
					} else {
						next.setContent(content);
					}
					await next;
				}
			}
		},
		async cardListContent(event, trigger, player) {
			const { createTempCard, typePBTY } = lib.jlsg,
				cards = [];
			for (let cardName in event.cardList) {
				let num = event.cardList[cardName];
				while (num-- > 0) {
					let name = cardName,
						suit,
						nature,
						card;
					if (name.includes("|")) {
						const [suitx, _, namex, naturex] = name.split("|");
						if (["black", "red"].includes(suitx)) {
							suit = (suitx == "black" ? ["club", "spade"] : ["diamond", "heart"]).randomGet();
						} else if (suitx && suitx != "null") {
							suit = suitx;
						} else {
							suit = null;
						}
						if (naturex == "random") {
							nature = ["fire", "thunder"].randomGet();
						} else if (naturex == "null") {
							nature = null;
						} else if (naturex) {
							nature = naturex;
						} else {
							nature = undefined;
						}
						name = namex == "null" ? null : namex;
					} else if (name.startsWith("equip") && !name.endsWith("p")) {
						name = typePBTY["equip"].filter(i => get.subtype(i[2]) == name).randomGet()?.[2];
					}
					if (name) {
						if (!suit && !nature && nature !== null) {
							card = createTempCard(name, null, null, null, true);
						} else {
							card = createTempCard(name, suit, nature);
						}
					} else if (name === null) {
						card = createTempCard(null, suit, nature);
					}
					if (card) {
						cards.push(card);
					}
				}
			}
			if (cards.length) {
				await player.gain({ cards, animate: "draw2" });
			}
		},
		async processContent(event, trigger, player) {
			// 约定：process 内容必须以 chooseTarget 作为首个键以初始化 targets，后续动作键才会执行
			let targets, check;
			for (let i in event.process) {
				const args = event.process[i];
				if (i == "check") {
					check = args;
					continue;
				}
				if (i == "chooseTarget") {
					let filter, skip;
					for (let j in args) {
						if (typeof args[j] == "string") {
							if (args[j] == "player") {
								args[j] = player;
							} else if (args[j] == "all") {
								skip = true;
								continue;
							}
						} else if (typeof args[j] == "function") {
							if (!filter) {
								filter = args[j];
							}
						}
					}
					if (skip) {
						targets = game.filterPlayer(current => (filter || lib.filter.all)(null, player, current));
					} else {
						const result = await player.chooseTarget(event.prompt, ...args).forResult();
						targets = result?.bool && result?.targets?.length ? result.targets : [];
					}
					continue;
				}
				for (let j in args) {
					if (args[j] == "player") {
						args[j] = player;
					}
				}
				if (!targets?.length) {
					continue;
				}
				targets.sortBySeat(_status.currentPhase);
				for (const target of targets) {
					if ((check && !check(player, target)) || !target.isIn()) {
						continue;
					}
					if (i == "removeSkills") {
						let skills = target
							.getSkills(null, false, false)
							.filter(skill => !lib.filter.skillDisabled(skill) && !get.info(skill)?.charlotte)
							.randomGets(args[0]);
						if (skills.length) {
							await target[i](skills);
						}
					} else {
						await target[i](...args);
					}
				}
			}
		},
		get getEffects() {
			const list = {
				征伐: [
					{
						str: "获得六张随机属性【杀】",
						cardList: {
							"||sha|random": 6,
						},
					},
					{
						str: "获得两张【酒】、三张【杀】",
						cardList: {
							jiu: 2,
							"||sha|null": 3,
						},
					},
					{
						str: "获得一张【酒】、两张【铁索连环】、一张火【杀】、一张雷【杀】",
						cardList: {
							jiu: 1,
							tiesuo: 2,
							"||sha|fire": 1,
							"||sha|thunder": 1,
						},
					},
					{
						str: "获得一张【贯石斧】、一张【酒】、两张随机属性【杀】、两张随机牌",
						cardList: {
							guanshi: 1,
							jiu: 1,
							"||sha|random": 2,
							"||null": 2,
						},
					},
					{
						str: "获得一张【丈八蛇矛】、四张随机牌",
						cardList: {
							zhangba: 1,
							"||null": 4,
						},
					},
					{
						str: "获得一张【麒麟弓】、一张【酒】、两张随机属性【杀】",
						cardList: {
							qilin: 1,
							jiu: 1,
							"||sha|random": 2,
						},
					},
					{
						str: "获得一张【青龙偃月刀】、四张随机属性【杀】",
						cardList: {
							qinglong: 1,
							"||sha|random": 4,
						},
					},
					{
						str: "获得一张【诸葛连弩】、一张进攻马、三张随机属性【杀】",
						cardList: {
							zhuge: 1,
							equip4: 1,
							"||sha|random": 3,
						},
					},
					{
						str: "获得一张【古锭刀】、一张【过河拆桥】、一张【酒】、一张随机属性【杀】",
						cardList: {
							guding: 1,
							guohe: 1,
							jiu: 1,
							"||sha|random": 1,
						},
					},
					{
						str: "获得一张【寒冰剑】、一张【杀】、一张火【杀】、一张雷【杀】",
						cardList: {
							hanbing: 1,
							"||sha|null": 1,
							"||sha|fire": 1,
							"||sha|thunder": 1,
						},
					},
					{
						str: "获得一张【朱雀羽扇】、一张【酒】、两张随机属性【杀】",
						cardList: {
							zhuque: 1,
							jiu: 1,
							"||sha|random": 2,
						},
					},
					{
						str: "获得一张【雌雄双股剑】、一张【酒】、两张随机属性【杀】",
						cardList: {
							cixiong: 1,
							jiu: 1,
							"||sha|random": 2,
						},
					},
					{
						str: "获得一张【方天画戟】、一张【酒】、两张随机属性【杀】",
						cardList: {
							fangtian: 1,
							jiu: 1,
							"||sha|random": 2,
						},
					},
					{
						str: "获得一张【青釭剑】、一张【酒】、两张随机属性【杀】",
						cardList: {
							qinggang: 1,
							jiu: 1,
							"||sha|random": 2,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【袖箭】、一张随机武器牌、一张【酒】、一张【杀】",
						cardList: {
							jlsgqs_xiujian: 1,
							equip1: 1,
							jiu: 1,
							"||sha|null": 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【七星宝刀】、一张随机武器牌、一张【酒】、一张【杀】",
						cardList: {
							jlsgqs_qixingbaodao: 1,
							equip1: 1,
							jiu: 1,
							"||sha|null": 1,
						},
					},
					{
						str: "获得一张【火攻】、四张花色不同的随机牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [];
							let card = createTempCard("huogong");
							if (card) {
								cards.push(card);
							}
							for (let suit of lib.suit) {
								let card = createTempCard(null, suit);
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得两张【火攻】、两张【铁索连环】",
						cardList: {
							huogong: 2,
							tiesuo: 2,
						},
					},
					{
						str: "获得两张【决斗】、两张【杀】",
						cardList: {
							juedou: 2,
							"||sha|null": 2,
						},
					},
					{
						str: "获得三张【万箭齐发】",
						cardList: {
							wanjian: 3,
						},
					},
					{
						str: "获得三张【南蛮入侵】",
						cardList: {
							nanman: 3,
						},
					},
					{
						str: "获得一张【南蛮入侵】、一张【万箭齐发】、一张【决斗】",
						cardList: {
							nanman: 1,
							wanjian: 1,
							juedou: 1,
						},
					},
					{
						str: "获得六张【过河拆桥】",
						cardList: {
							guohe: 6,
						},
					},
					{
						str: "获得四张【顺手牵羊】",
						cardList: {
							shunshou: 4,
						},
					},
					{
						str: "获得一张【过河拆桥】、一张【顺手牵羊】、一张【决斗】、一张【酒】、一张【杀】",
						cardList: {
							guohe: 1,
							shunshou: 1,
							juedou: 1,
							jiu: 1,
							"||sha|null": 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得三张【欲擒故纵】",
						cardList: {
							jlsgqs_yuqinguzong: 3,
						},
					},
					{
						str: "获得一张【乐不思蜀】、一张【兵粮寸断】、一张【闪电】",
						cardList: {
							lebu: 1,
							bingliang: 1,
							shandian: 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【乐不思蜀】、一张【兵粮寸断】、一张【水淹七军】",
						cardList: {
							lebu: 1,
							bingliang: 1,
							jlsgqs_shuiyanqijun: 1,
						},
					},
					{
						str: "令一名角色交给你四张牌",
						content: {
							chooseTarget: [
								true,
								1,
								(_, player, target) => target != player && target.countGainableCards(player, "he"),
								target => {
									let num = Math.min(target.countGainableCards(get.player(), "he"), 4);
									return num * get.effect(target, { name: "shunshou_copy2" }, get.player());
								},
							],
							check: (player, target) => target.countGainableCards(player, "he"),
							chooseToGive: [true, 4, "player", "he"],
						},
					},
					{
						str: "令至多两名角色各交给你两张牌",
						content: {
							chooseTarget: [
								true,
								[1, 2],
								(_, player, target) => target != player && target.countGainableCards(player, "he"),
								target => {
									let num = Math.min(target.countGainableCards(get.player(), "he"), 2);
									return num * get.effect(target, { name: "shunshou_copy2" }, get.player());
								},
							],
							check: (player, target) => target.countGainableCards(player, "he"),
							chooseToGive: [true, 2, "player", "he"],
						},
					},
					{
						str: "令所有其他角色各交给你一张牌",
						content: {
							chooseTarget: [true, "all", (_, player, target) => target != player && target.countGainableCards(player, "he")],
							check: (player, target) => target.countGainableCards(player, "he"),
							chooseToGive: [true, 1, "player", "he"],
						},
					},
					{
						str: "令一名角色弃置六张牌",
						content: {
							chooseTarget: [
								true,
								1,
								(_, player, target) => target.countDiscardableCards(target, "he"),
								target => {
									let num = Math.min(target.countDiscardableCards(target, "he"), 6);
									return num * get.effect(target, { name: "guohe_copy2" }, get.player());
								},
							],
							check: (player, target) => target.countDiscardableCards(target, "he"),
							chooseToDiscard: [true, 6, "he"],
						},
					},
					{
						str: "令至多两名角色各弃置四张牌",
						content: {
							chooseTarget: [
								true,
								[1, 2],
								(_, player, target) => target.countDiscardableCards(target, "he"),
								target => {
									let num = Math.min(target.countDiscardableCards(target, "he"), 4);
									return num * get.effect(target, { name: "guohe_copy2" }, get.player());
								},
							],
							check: (player, target) => target.countDiscardableCards(target, "he"),
							chooseToDiscard: [true, 4, "he"],
						},
					},
					{
						str: "令所有其他角色各弃置两张牌",
						content: {
							chooseTarget: [true, "all", (_, player, target) => target != player && target.countDiscardableCards(target, "he")],
							check: (player, target) => target.countDiscardableCards(target, "he"),
							chooseToDiscard: [true, 2, "he"],
						},
					},
					{
						str: "令任意名角色横置",
						content: {
							chooseTarget: [true, [1, Infinity], () => true, target => get.effect(target, { name: "tiesuo" }, get.player())],
							link: [true],
						},
					},
					{
						str: "令一名角色翻面",
						content: {
							chooseTarget: [
								true,
								1,
								() => true,
								target => {
									if (target.isTurnedOver()) {
										if (target.hasSkillTag("noturn")) {
											return 0;
										}
										return lib.jlsg.ai.aiAttitude(get.player(), target);
									}
									return -lib.jlsg.ai.aiAttitude(get.player(), target);
								},
							],
							turnOver: [],
						},
					},
					{
						str: "对一名角色造成2点伤害",
						content: {
							chooseTarget: [true, 1, () => true, target => get.damageEffect(target, get.player(), get.player())],
							damage: [2],
						},
					},
					{
						str: "对一名角色造成2点雷电伤害",
						content: {
							chooseTarget: [true, 1, () => true, target => get.damageEffect(target, get.player(), get.player(), "thunder")],
							damage: [2, "thunder"],
						},
					},
					{
						str: "对一名角色造成2点火焰伤害",
						content: {
							chooseTarget: [true, 1, () => true, target => get.damageEffect(target, get.player(), get.player(), "fire")],
							damage: [2, "fire"],
						},
					},
					{
						str: "对至多两名角色各造成1点伤害",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.damageEffect(target, get.player(), get.player())],
							damage: [1],
						},
					},
					{
						str: "对至多两名角色各造成1点雷电伤害",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.damageEffect(target, get.player(), get.player(), "thunder")],
							damage: ["thunder"],
						},
					},
					{
						str: "对至多两名角色各造成1点火焰伤害",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.damageEffect(target, get.player(), get.player(), "fire")],
							damage: ["fire"],
						},
					},
					{
						str: "对所有其他角色各造成1点伤害",
						content: {
							chooseTarget: [true, "all", (_, player, target) => player != target, target => get.damageEffect(target, get.player(), get.player())],
							damage: [],
						},
					},
					{
						str: "对所有其他角色各造成1点雷电伤害",
						content: {
							chooseTarget: [true, "all", (_, player, target) => player != target, target => get.damageEffect(target, get.player(), get.player(), "thunder")],
							damage: ["thunder"],
						},
					},
					{
						str: "对所有其他角色各造成1点火焰伤害",
						content: {
							chooseTarget: [true, "all", (_, player, target) => player != target, target => get.damageEffect(target, get.player(), get.player(), "fire")],
							damage: ["fire"],
						},
					},
					{
						str: "令一名角色失去2点体力",
						content: {
							chooseTarget: [true, 1, () => true, target => get.effect(target, { name: "losehp" }, get.player())],
							loseHp: [2],
						},
					},
					{
						str: "令至多两名角色各失去1点体力",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.effect(target, { name: "losehp" }, get.player())],
							loseHp: [1],
						},
					},
					{
						str: "令所有其他角色各失去1点体力",
						content: {
							chooseTarget: [true, "all", (_, player, target) => player != target, target => get.effect(target, { name: "losehp" }, get.player(), get.player())],
							loseHp: [1],
						},
					},
					{
						str: "令一名角色减少2点体力上限",
						content: {
							chooseTarget: [true, 1, () => true, target => -get.attitude(get.player(), target) * target.maxHp],
							loseMaxHp: [2],
						},
					},
					{
						str: "令至多两名角色各减少1点体力上限",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => -get.attitude(get.player(), target) * target.maxHp],
							loseMaxHp: [1],
						},
					},
					{
						str: "令所有其他角色各减少1点体力上限",
						content: {
							chooseTarget: [true, "all", (_, player, target) => player != target, target => -get.attitude(get.player(), target) * target.maxHp],
							loseMaxHp: [1],
						},
					},
					{
						str: "令一名角色随机失去两个技能",
						content: {
							chooseTarget: [
								true,
								1,
								(_, __, target) => target.getSkills(null, false, false).length,
								target => {
									return -get.attitude(target, get.player()) * target.getSkills(null, false, false).length;
								},
							],
							removeSkills: [2],
						},
					},
					{
						str: "令至多两名角色各随机失去一个技能",
						content: {
							chooseTarget: [
								true,
								[1, 2],
								(_, __, target) => target.getSkills(null, false, false).length,
								target => {
									return -get.attitude(target, get.player()) * target.getSkills(null, false, false).length;
								},
							],
							removeSkills: [1],
						},
					},
				],
				宁息: [
					{
						str: "获得六张【闪】",
						cardList: {
							shan: 6,
						},
					},
					{
						str: "获得四张【桃】",
						cardList: {
							tao: 4,
						},
					},
					{
						str: "获得两张【闪】、两张【桃】",
						cardList: {
							shan: 2,
							tao: 2,
						},
					},
					{
						jlsg_qs: true,
						str: "获得三张【梅】",
						cardList: {
							jlsgqs_mei: 3,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【闪】、一张【桃】、一张【酒】、一张【梅】",
						cardList: {
							shan: 1,
							tao: 1,
							jiu: 1,
							jlsgqs_mei: 1,
						},
					},
					{
						str: "获得一张防御马、一张【藤甲】",
						cardList: {
							equip3: 1,
							tengjia: 1,
						},
					},
					{
						str: "获得一张防御马、一张【白银狮子】",
						cardList: {
							equip3: 1,
							baiyin: 1,
						},
					},
					{
						str: "获得一张防御马、一张【八卦阵】",
						cardList: {
							equip3: 1,
							bagua: 1,
						},
					},
					{
						str: "获得一张防御马、一张【仁王盾】",
						cardList: {
							equip3: 1,
							renwang: 1,
						},
					},
					{
						str: "获得三张【白银狮子】",
						cardList: {
							baiyin: 3,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【玉玺】、一张防具牌、一张【无懈可击】、一张【梅】",
						cardList: {
							jlsgqs_yuxi: 1,
							equip2: 1,
							wuxie: 1,
							jlsgqs_mei: 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【太平要术】、一张防具牌、一张【无懈可击】、一张【梅】",
						cardList: {
							jlsgqs_taipingyaoshu: 1,
							equip2: 1,
							wuxie: 1,
							jlsgqs_mei: 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【锦囊袋】、一张防具牌、一张【无中生有】、一张【梅】",
						cardList: {
							jlsgqs_jinnangdai: 1,
							equip2: 1,
							wuzhong: 1,
							jlsgqs_mei: 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【木牛流马】、一张防具牌、一张【无中生有】、一张【梅】",
						cardList: {
							jlsgqs_muniu: 1,
							equip2: 1,
							wuzhong: 1,
							jlsgqs_mei: 1,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【孔明灯】、一张防具牌、两张【无中生有】",
						cardList: {
							jlsgqs_kongmingdeng: 1,
							equip2: 1,
							wuzhong: 2,
						},
					},
					{
						jlsg_qs: true,
						str: "获得一张【遁甲天书】、一张防御马、一张进攻马",
						cardList: {
							jlsgqs_dunjiatianshu: 1,
							equip3: 1,
							equip4: 1,
						},
					},
					{
						str: "获得三张【无中生有】",
						cardList: {
							wuzhong: 3,
						},
					},
					{
						str: "获得六张【无懈可击】",
						cardList: {
							wuxie: 6,
						},
					},
					{
						str: "获得四张【五谷丰登】",
						cardList: {
							wugu: 4,
						},
					},
					{
						str: "获得四张【桃园结义】",
						cardList: {
							taoyuan: 4,
						},
					},
					{
						jlsg_qs: true,
						str: "获得四张【青梅煮酒】",
						cardList: {
							jlsgqs_qingmeizhujiu: 4,
						},
					},
					{
						jlsg_qs: true,
						str: "获得三张【望梅止渴】",
						cardList: {
							jlsgqs_wangmeizhike: 3,
						},
					},
					{
						str: "令一名角色摸六张牌",
						content: {
							chooseTarget: [true, 1, () => true, target => get.effect(target, { name: "draw" }, get.player())],
							draw: [6],
						},
					},
					{
						str: "令至多两名角色各摸四张牌",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.effect(target, { name: "draw" }, get.player())],
							draw: [4],
						},
					},
					{
						str: "令所有角色各摸两张牌",
						content: {
							chooseTarget: [true, "all", () => true, target => get.effect(target, { name: "draw" }, get.player())],
							draw: [2],
						},
					},
					{
						str: "令一名角色回复3点体力",
						content: {
							chooseTarget: [true, 1, () => true, target => get.recoverEffect(target, get.player(), get.player())],
							recover: [3],
						},
					},
					{
						str: "令至多两名角色各回复2点体力",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.recoverEffect(target, get.player(), get.player())],
							recover: [2],
						},
					},
					{
						str: "令所有角色各回复1点体力",
						content: {
							chooseTarget: [true, "all", () => true, target => get.recoverEffect(target, get.player(), get.player())],
							recover: [1],
						},
					},
					{
						str: "令一名角色增加2点体力上限",
						content: {
							chooseTarget: [true, 1, () => true, target => get.attitude(get.player(), target)],
							gainMaxHp: [2],
						},
					},
					{
						str: "令至多两名角色各增加1点体力上限",
						content: {
							chooseTarget: [true, [1, 2], () => true, target => get.attitude(get.player(), target)],
							gainMaxHp: [1],
						},
					},
					{
						str: "令所有角色各增加1点体力上限",
						content: {
							chooseTarget: [true, "all", () => true, target => get.attitude(get.player(), target)],
							gainMaxHp: [1],
						},
					},
					{
						str: "摸牌阶段额定摸牌数+2",
						async content(event, trigger, player) {
							player.addSkill("jlsg_lingze_buff");
							player.storage.jlsg_lingze_buff.draw += 2;
							player.markSkill("jlsg_lingze_buff");
						},
					},
					{
						str: "使用【杀】次数上限+4",
						async content(event, trigger, player) {
							player.addSkill("jlsg_lingze_buff");
							player.storage.jlsg_lingze_buff.shaUsable += 4;
							player.markSkill("jlsg_lingze_buff");
						},
					},
					{
						str: "手牌上限+4",
						async content(event, trigger, player) {
							player.addSkill("jlsg_lingze_buff");
							player.storage.jlsg_lingze_buff.maxHandcard += 4;
							player.markSkill("jlsg_lingze_buff");
						},
					},
				],
				混沌: [
					{
						str: "获得六张随机牌",
						cardList: {
							"||null": 6,
						},
					},
					{
						str: "获得六张随机红色牌",
						cardList: {
							"red||null": 6,
						},
					},
					{
						str: "获得六张随机黑色牌",
						cardList: {
							"black||null": 6,
						},
					},
					{
						str: "获得六张随机红桃牌",
						cardList: {
							"heart||null": 6,
						},
					},
					{
						str: "获得六张随机黑桃牌",
						cardList: {
							"spade||null": 6,
						},
					},
					{
						str: "获得六张随机方片牌",
						cardList: {
							"diamond||null": 6,
						},
					},
					{
						str: "获得六张随机梅花牌",
						cardList: {
							"club||null": 6,
						},
					},
					{
						str: "获得三张基本牌、三张锦囊牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [];
							let num = 3,
								cardList = lib.inpile.filter(name => get.type(name) == "basic");
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							num = 3;
							cardList = lib.inpile.filter(name => get.type2(name) == "trick");
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得六张基本牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [],
								cardList = lib.inpile.filter(name => get.type(name) == "basic");
							let num = 6;
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得三张基本牌、两张装备牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [];
							let num = 3,
								cardList = lib.inpile.filter(name => get.type(name) == "basic");
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							num = 2;
							cardList = lib.inpile.filter(name => get.type2(name) == "equip");
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得四张装备牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [],
								cardList = lib.inpile.filter(name => get.type(name) == "equip");
							let num = 4;
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得三张武器牌",
						cardList: {
							equip1: 3,
						},
					},
					{
						str: "获得三张防具牌",
						cardList: {
							equip2: 3,
						},
					},
					{
						jlsg_qs: true,
						str: "获得三张宝物牌",
						cardList: {
							equip5: 3,
						},
					},
					{
						str: "获得三张锦囊牌、两张装备牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [];
							let num = 3,
								cardList = lib.inpile.filter(name => get.type2(name) == "trick");
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							num = 2;
							cardList = lib.inpile.filter(name => get.type2(name) == "equip");
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得五张锦囊牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [],
								cardList = lib.inpile.filter(name => get.type2(name) == "trick");
							let num = 5;
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得五张普通锦囊牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [],
								cardList = lib.inpile.filter(name => get.type(name) == "trick");
							let num = 5;
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "获得五张延时锦囊牌",
						async content(event, trigger, player) {
							const { createTempCard } = lib.jlsg,
								cards = [],
								cardList = lib.inpile.filter(name => get.type(name, false) == "delay");
							let num = 5;
							while (num-- > 0) {
								let card = createTempCard(cardList.randomGet());
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await player.gain({ cards, animate: "draw2" });
							}
						},
					},
					{
						str: "弃置所有手牌，获得两倍的基本牌、锦囊牌或装备",
						async content(event, trigger, player) {
							const hs = player.getDiscardableCards(player, "h");
							if (hs.length) {
								const next = player.discard(hs);
								await next;
								const cards = next.cards;
								let num = cards.length * 2;
								if (!cards.length) {
									return;
								}
								const type = ["basic", "trick", "equip"].randomGet(),
									list = [];
								let cardList = lib.inpile.filter(name => get.type2(name, player) == type);
								while (num-- > 0) {
									let card = lib.jlsg.createTempCard(cardList.randomGet(), null, null, null, true);
									if (card) {
										list.add(card);
									}
								}
								if (list.length) {
									await player.gain(list, "draw", "log");
								}
							}
						},
					},
					{
						str: "选择任意名其他角色，从这些角色的每个区域里各随机获得一张牌",
						async content(event, trigger, player) {
							const { targets } = await player
								.chooseTarget([1, game.countPlayer()], `选择任意名其他角色，从这些角色的每个区域里各随机获得一张牌`, true)
								.set("filterTarget", (card, player, target) => target != player && target.countGainableCards(player, "hej"))
								.set("ai", target => {
									const player = get.player();
									return get.effect(target, { name: "shunshou_copy" }, player, player);
								})
								.forResult();
							if (targets?.length) {
								targets.sortBySeat(_status.currentPhase);
								const lose_list = [],
									position = "hej";
								for (const target of targets) {
									for (let i of position) {
										if (target.countGainableCards(player, i)) {
											const card = target.getGainableCards(player, i).randomGet();
											lose_list.push([target, [card]]);
										}
									}
								}
								await game
									.loseAsync({
										player,
										lose_list,
										cards: lose_list.flatMap(([target, cards]) => cards),
										animate: "giveAuto",
									})
									.setContent(lib.jlsg.gaincardToOne);
								await game.delayx();
							}
						},
					},
					{
						str: "选择至少两名角色，令这些角色顺时针各视为对你此法选择的剩余角色使用一张【杀】",
						async content(event, trigger, player) {
							const result = await player
								.chooseTarget([2, game.countPlayer()], `选择至少两名角色，令这些角色顺时针各视为对你此法选择的剩余角色使用一张【杀】`, true)
								.set("ai", target => {
									const player = get.player(),
										sha = get.autoViewAs({ name: "sha", isCard: true }, []);
									if (get.attitude(player, target) > 0) {
										return target.getUseValue(sha, false, false);
									} else {
										return get.attitude(player, target) < 0;
									}
								})
								.forResult();
							if (result.bool) {
								const targets = result.targets.sortBySeat(_status.currentPhase).reverse(),
									sha = get.autoViewAs({ name: "sha", isCard: true }, []);
								for (const target of targets) {
									if (!target.isIn()) {
										continue;
									}
									const targetx = targets.filter(i => i != target && target.canUse(sha, i, false)).sortBySeat(target);
									if (targetx.length) {
										await target.useCard(sha, targetx);
									}
								}
							}
						},
					},
					{
						str: "选择一名角色，令其对其余所有角色连续使用六张随机普通锦囊牌",
						async content(event, trigger, player) {
							const list = lib.inpile.filter(name => {
								if (get.type(name) != "trick") {
									return false;
								}
								let info = lib.card[name];
								return info && !info.filterAddedTarget;
							});
							const getCard = name => get.autoViewAs({ name, isCard: true }, []);
							const canUseToOthers = (target, name) => game.hasPlayer(current => current != target && target.canUse(getCard(name), current, false, false));
							const result = await player
								.chooseTarget("选择一名角色，令其对其余所有角色连续使用六张随机普通锦囊牌", true)
								.set("filterTarget", (_, player, target) => get.event().list.some(name => canUseToOthers(target, name)))
								.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt"))
								.set("list", list)
								.forResult();
							if (result.bool) {
								const target = result.targets[0];
								event.cards = [];
								while (event.cards.length < 6 && target.isIn()) {
									const cards = list.filter(name => canUseToOthers(target, name));
									if (!cards.length) {
										break;
									}
									const card = getCard(cards.randomGet());
									const targets = game
										.filterPlayer(current => {
											if (current == target) {
												return false;
											}
											return target.canUse(card, current, false, false);
										})
										.sortBySeat(_status.currentPhase);
									if (!targets.length) {
										continue;
									}
									event.cards.push(card.name);
									await target.useCard(card, targets, false);
								}
							}
						},
					},
					{
						str: "选择一名角色，令其对其余所有角色连续使用六张同名普通锦囊牌",
						async content(event, trigger, player) {
							const list = lib.inpile.filter(name => {
								if (get.type(name) != "trick") {
									return false;
								}
								let info = lib.card[name];
								return info && !info.filterAddedTarget;
							});
							const getCard = name => get.autoViewAs({ name, isCard: true }, []);
							const canUseToOthers = (target, name) => game.hasPlayer(current => current != target && target.canUse(getCard(name), current, false, false));
							const result = await player
								.chooseTarget("选择一名角色，令其对其余所有角色连续使用六张同名普通锦囊牌", true)
								.set("filterTarget", (_, player, target) => get.event().list.some(name => canUseToOthers(target, name)))
								.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt"))
								.set("list", list)
								.forResult();
							if (result.bool) {
								const target = result.targets[0];
								const cards = list.filter(name => canUseToOthers(target, name));
								if (!cards.length) {
									return;
								}
								const cardName = cards.randomGet();
								event.card = getCard(cardName);
								game.log(target, "使用的牌为", get.translation(cardName));
								for (let i = 0; i < 6; i++) {
									if (!target.isIn()) {
										break;
									}
									const card = getCard(cardName);
									const targets = game.filterPlayer(current => current != target && target.canUse(card, current, false, false)).sortBySeat(_status.currentPhase);
									if (!targets.length) {
										break;
									}
									await target.useCard(
										card,
										targets.filter(i => i.isIn()),
										false
									);
								}
							}
						},
					},
					{
						str: "选择失去任意个技能，然后获得三倍数量的技能",
						async content(event, trigger, player) {
							const skills = player.getSkills(null, false, false).filter(i => {
								if (!lib.translate[i] || !lib.translate[i + "_info"]) {
									return false;
								}
								let info = get.info(i);
								return info && !info.charlotte;
							});
							if (skills.length) {
								const buttons = skills.map(i => [i, '<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【' + get.translation(i) + "】</div><div>" + lib.translate[i + "_info"] + "</div></div>"]);
								const result = await player
									.chooseButton([1, skills.length], true, ["选择要失去的技能（一次性至多获得50个技能）", [buttons, "textbutton"]])
									.set("ai", button => {
										if (get.info(button.link).ai?.neg) {
											return 114514;
										}
										if (ui.selected.buttons?.length >= 16) {
											return 0;
										}
										return 5 - get.skillRank(button.link);
									})
									.forResult();
								if (result.bool) {
									let gains = get.gainableSkills((info, skill, character) => !lib.jlsg.skillDisabled(skill, player));
									let num = Math.min(result.links.length * 3, 50);
									gains = gains.randomGets(num);
									player.changeSkills(gains, result.links).set("$handle", lib.jlsg.changeSkillsHandle);
								}
							}
						},
					},
					{
						str: "选择任意名角色，令这些角色各随机失去一个非初始技能，然后随机获得两个技能",
						async content(event, trigger, player) {
							const result = await player
								.chooseTarget("选择任意名角色，令这些角色各随机失去一个非初始技能，然后随机获得两个技能", true, [1, game.countPlayer()])
								.set("ai", target => {
									const player = get.player(),
										extra = target.getSkills(null, false, false).filter(skill => !lib.filter.skillDisabled(skill) && !get.info(skill)?.charlotte && !target.getStockSkills().includes(skill)).length;
									return -lib.jlsg.ai.aiAttitude(player, target) * 2 + Math.min(extra, 3);
								})
								.forResult();
							if (result.bool) {
								result.targets.sortBySeat(_status.currentPhase);
								for (const target of result.targets) {
									const loseList = target
										.getSkills(null, false, false)
										.filter(skill => !lib.filter.skillDisabled(skill) && !get.info(skill)?.charlotte)
										.removeArray(target.getStockSkills());
									if (loseList.length) {
										await target.removeSkills(loseList.randomGet());
									}
									const addList = get.gainableSkills((info, skill, character) => !lib.jlsg.skillDisabled(skill, target)).randomGets(2);
									if (addList.length) {
										await target.addSkills(addList);
									}
								}
							}
						},
					},
					{
						str: "连续进行六次判定，结果为：红桃，增加1点体力上限并回复1点体力；黑桃，失去1点体力；梅花，随机弃置一点手牌；方片，摸四张牌",
						async content(event, trigger, player) {
							let num = 6;
							while (num-- > 0) {
								if (!player.isIn()) {
									break;
								}
								await player
									.judge(result => {
										if (get.color(result) == "black") {
											return 0;
										}
										return 1;
									})
									.set("judgestr", "许愿")
									.set("judge2", function (result) {
										return result.bool ? true : false;
									})
									.set("callback", async function (event, trigger, player) {
										const suit = event.judgeResult.suit;
										if (suit == "heart") {
											await player.gainMaxHp(1);
											await player.recover(1);
										} else if (suit == "spade") {
											await player.loseHp(1);
										} else if (suit == "club") {
											const cards = player.getDiscardableCards(player, "h");
											if (cards.length) {
												await player.discard(cards.randomGets(1));
											}
										} else if (suit == "diamond") {
											await player.draw(4);
										}
									});
							}
						},
					},
					{
						str: "连续进行六次判定，结果为：红桃，摸牌数+1；黑桃，失去1点体力；梅花，手牌上限+1；方片，使用【杀】次数上限+1",
						async content(event, trigger, player) {
							let num = 6;
							while (num-- > 0) {
								if (!player.isIn()) {
									break;
								}
								await player
									.judge(result => {
										if (get.color(result) == "black") {
											return 0;
										}
										return 1;
									})
									.set("judgestr", "许愿")
									.set("judge2", function (result) {
										return result.bool ? true : false;
									})
									.set("callback", async function (event, trigger, player) {
										const suit = event.judgeResult.suit;
										if (suit == "heart") {
											player.addSkill("jlsg_lingze_buff");
											player.storage.jlsg_lingze_buff.draw++;
											player.markSkill("jlsg_lingze_buff");
										} else if (suit == "spade") {
											await player.loseHp(1);
										} else if (suit == "club") {
											player.addSkill("jlsg_lingze_buff");
											player.storage.jlsg_lingze_buff.maxHandcard++;
											player.markSkill("jlsg_lingze_buff");
										} else if (suit == "diamond") {
											player.addSkill("jlsg_lingze_buff");
											player.storage.jlsg_lingze_buff.shaUsable++;
											player.markSkill("jlsg_lingze_buff");
										}
									});
							}
						},
					},
					{
						str: "选择任意名角色，令这些角色各进行一次【闪电】判定",
						content: {
							chooseTarget: [true, [1, Infinity], () => true, target => -get.attitude(get.player(), target)],
							executeDelayCardEffect: ["shandian"],
						},
					},
				],
			};
			let jlsg_qs = false;
			if (_status.connectMode) {
				if (lib.configOL.cardPack.includes("jlsg_qs")) {
					jlsg_qs = true;
				}
			} else if (lib.config.cards.includes("jlsg_qs")) {
				jlsg_qs = true;
			}
			if (!jlsg_qs) {
				for (let type in list) {
					list[type] = list[type].filter(i => !i.jlsg_qs);
				}
			}
			const result = {};
			for (let type in list) {
				result[type] = Object.fromEntries(list[type].map((v, i) => [i + 1, v]));
			}
			delete this.getEffects;
			this.getEffects = result;
			return result;
		},
		get typeSkills() {
			let list = {
				征伐: ["长驱", "电界", "横江", "无双", "龙胆", "习武", "酒诗", "狂风", "纵欲", "慧觑", "止戈", "断粮", "引兵", "神速", "咆哮", "武圣", "权倾", "扫讨", "笔伐", "剑舞", "贿生", "悲歌", "缮甲", "献祭", "征南", "整毅", "蒺藜", "义从", "扰梦", "虎痴", "啖睛", "诈降", "谱毁", "无畏", "焚营", "伏诛", "严教", "授计", "溃诛", "祸世", "鸩毒", "湮灭", "母仪", "反间", "千幻", "神戟", "琴音", "顺世", "铁骑", "尚义", "猛进", "主宰", "惴恐", "逆施", "奔袭", "夙隐", "诋毁", "鱼忧", "索魂", "八门", "三治", "残掠", "仇决", "国色", "鬼门", "极弓", "蛮裔", "震魂", "劫焰", "刚烈", "卸甲", "调度", "拒战", "观虚", "木牛", "寝情", "暴政", "突围", "轻袭", "薮影", "眩惑", "神威", "缔盟", "鸡肋", "魔兽", "傲才", "沉鱼", "魔舞", "魅心", "送丧", "落雷", "狂傲", "纵情", "解烦", "温酒", "踏破", "凤吟", "虎啸", "司敌", "搏战", "忠勇", "求援", "屯田", "逐寇", "曼舞", "过论", "忠魂", "蚕食", "勇继", "国士", "画策", "游侠", "贺春", "炼体", "狂斧", "戟舞", "献州", "奋威", "伏射", "虚猩", "活墨", "天启", "朝臣", "颂词", "驱虎", "狼顾", "灭计", "谦冲", "蓄劲", "魔箭", "奇袭", "恃傲", "制敌", "死谏", "弓骑", "乱嗣", "强袭", "凌波", "星舞", "专擅", "乱武", "旋风", "修罗", "三绝", "绝策", "决裂", "咒缚", "激诏", "攻心", "延粮", "谗陷", "集军", "折节", "火计", "醉酒", "截军", "妖惑", "待劳", "掠阵", "乱政", "凌怒", "祸水", "忧戎", "悍勇", "落雁", "素检", "藏书", "永劫", "神愤", "舌剑", "埋伏", "烈弓", "烈医", "逐鹿", "知命", "摧锋", "陷嗣", "挑衅", "横行", "射戟", "戚乱", "龙咆", "朝凰", "酋首", "龙魂", "迷乱", "极武", "筹略", "米道", "罪论", "布教", "独进", "战绝", "飞军"],
				宁息: ["甘露", "孤城", "芳馨", "礼让", "存嗣", "严整", "天辩", "伏枥", "豹变", "法恩", "匡弼", "红颜", "大雾", "遗计", "蛮王", "兴学", "秉壹", "品第", "天姿", "姻盟", "绝勇", "御策", "诛暴", "羽化", "据守", "纵玄", "义谏", "谦逊", "温良", "明政", "矫诏", "威风", "才遇", "倾国", "娇媚", "无言", "五禽", "帷幕", "锦织", "鏖战", "放权", "狂暴", "闭月", "凤仪", "经纶", "连营", "七星", "乘风", "隐世", "天命", "溃围", "全政", "智迟", "极略", "贤士", "招降", "闪戏", "强识", "衍息", "仁德", "恭慎", "怀璧", "奇才", "勘误", "享乐", "帷幄", "困奋", "空城", "储元", "仁心", "权略", "淑贤", "雅士", "直言", "良缘", "游龙", "捧日", "归命", "昭心", "资国", "尚俭", "闺秀", "归心", "断念", "奋激", "涅槃", "武志", "省身", "武继", "忍忌", "落英", "扶汉", "祸心", "涉猎", "好施", "制衡", "父志", "普渡", "缓兵", "誓仇", "八阵", "忘隙", "昂扬", "陈情", "密诏", "明策", "才捷", "衡势", "掣政", "狡慧", "追尊", "倾城", "虎踞", "雅虑", "儒宗", "刚直", "激词", "伏间", "鼓舌", "自守", "无前", "迭嶂", "宴诛", "绝境", "淫恣", "英才", "举荐", "博略", "行殇", "怀异", "拜月", "重生", "权计", "矢北", "仙授", "结姻", "刀侍", "反骨", "渐营", "天香", "雄略", "龙变", "元化", "枭姬", "单骑", "同心", "狂言"],
				混沌: ["五禽", "烈弓", "冲阵", "凌虐", "募马", "残掠", "咆哮", "勘误", "征南", "米道", "智愚", "凌弱", "震魂", "流离", "乱武", "刚直", "摧锋", "劝降", "伏诛", "刻死", "享乐", "掩杀", "慷忾", "品第", "天策", "搏战", "大雾", "剑舞", "缓兵", "太平", "折节", "箜篌", "逆战", "掣政", "温良", "当先", "焚城", "帷幕", "天妒", "神戟", "国色", "追击", "制合", "八门", "炼体", "雷魂", "七星", "三分", "攻心", "蒺藜", "空城", "观虚", "火计", "激词", "变天", "骄矜", "恩怨", "雷祭", "洞察", "魔箭", "恃傲", "烈医", "虎缚", "严整", "饵敌", "固政", "忧恤", "威震", "闭月", "飞军", "蓄劲", "追忆", "龙吟", "隐世", "衡势", "凤吟", "断粮", "娇媚", "绝境", "专擅", "承志", "伏枥", "伏间", "酒诗", "连环", "才鉴", "乱政", "素检", "流云", "离间", "御象", "战绝", "暴政", "狂暴", "勇烈", "蛮王", "落英", "涅槃", "雅虑", "狂傲", "司敌", "峻刑", "回春", "挑衅", "惠敛", "狂袭", "倾城", "横江", "曼舞", "商道", "神愤", "君望", "天辩", "悍勇", "顺世", "鱼忧", "贤士", "滔乱", "雄异", "机巧", "弓骑", "刀侍", "怒发", "魅惑", "狂骨", "风雅", "魔舞", "截军", "匡弼", "索魂", "千幻", "闪戏", "挥泪", "不屈", "无畏", "结姻", "罪论", "怀橘", "巧变", "淑贤", "鏖战", "忧戎", "千骑", "湮灭", "狂言", "仙授", "纵玄"],
			};
			list["混沌"].addArray(list["征伐"].concat(list["宁息"])).unique();
			delete this.typeSkills;
			this.typeSkills = list;
			return list;
		},
		LZ_AI: {
			V: { sha: 1, shan: 1, tao: 1.6, jiu: 0.8, wuzhong: 1.8, shunshou: 1.5, guohe: 1.1, juedou: 1.2, huogong: 1.1, wanjian: 1.3, nanman: 1.3, tiesuo: 0.7, lebu: 1.1, bingliang: 1, shandian: 0.4, wuxie: 0.9, wugu: 0.8, taoyuan: 0.9, jlsgqs_mei: 2, null: 1 },
			D: [1, 1, 0.75, 0.6, 0.45, 0.35],
			ctx(player, trigger) {
				const att = p => get.attitude(player, p);
				const foes = game.filterPlayer(p => p !== player && att(p) < 0);
				const mates = game.filterPlayer(p => p !== player && att(p) > 0);
				const victim = trigger?.name === "damageBegin2" ? trigger.player : null;
				const sum = list => list.reduce((s, p) => s + p.hp, 0);
				return {
					me: player,
					trigger,
					hp: player.hp,
					maxHp: player.maxHp,
					lost: player.maxHp - player.hp,
					hand: player.countCards("h"),
					skills: player.getSkills(null, false, false).length,
					nZ: player.countExpansions("jlsg_zhuxing"),
					foes,
					mates,
					teamHpDiff: sum([player, ...mates]) - sum(foes),
					foeLow: foes.filter(p => p.hp <= 2).length,
					foeRich: foes.reduce((s, p) => s + p.countCards("he"), 0),
					inRange: foes.filter(p => player.inRange(p)).length,
					chain: game.players.filter(p => p.isLinked()).length,
					shaLeft: player.getCardUsable("sha", true) - player.getHistory("useCard", evt => evt.card?.name === "sha").length,
					equipFull: ["equip1", "equip2", "equip3", "equip4", "equip5"].every(i => player.getEquip(i)),
					victim,
					victimAlly: !!victim && att(victim) > 0,
					victimFoe: !!victim && att(victim) < 0,
					victimHp: victim?.hp ?? 0,
					damage: trigger?.num ?? 0,
					canKill: foes.some(p => p.hp <= 2),
				};
			},
			cardValue(name, S) {
				let v = this.V[name] ?? 1.2;
				if (name === "sha" && S.shaLeft <= 0) {
					v *= 0.5;
				} else if (name === "tao" && S.lost === 0) {
					v *= 0.7;
				}
				return v;
			},
			bundle(cardList, S) {
				let sum = 0;
				for (const key in cardList) {
					const name = key.includes("|") ? key.split("|")[2] : key;
					for (let i = 0; i < cardList[key]; i++) sum += this.cardValue(name === "null" ? null : name, S) * this.D[Math.min(i, 5)];
				}
				return sum;
			},
			effectScore(info, S) {
				if (info.str === "获得随机两个技能") {
					return 2 * 2.2 * Math.max(0.4, 1 - (S.skills - 2) * 0.12);
				} else if (info.cardList) {
					return this.bundle(info.cardList, S);
				}
				const fn = this.custom[info.str];
				return fn ? fn.call(this, S) : 0;
			},
			poolEV(pool, S) {
				const s = pool.map(e => this.effectScore(e, S)).sort((a, b) => b - a),
					n = s.length;
				if (n < 3) {
					return s[0] ?? 0;
				}
				let ev = 0;
				for (let i = 0; i < n; i++) {
					const below = n - 1 - i;
					if (below < 2) {
						continue;
					}
					ev += (s[i] * ((3 / n) * (below * (below - 1)))) / ((n - 1) * (n - 2));
				}
				return ev;
			},
			pickEffect(record, S) {
				let best = -Infinity,
					index = 0;
				record.forEach((info, i) => {
					const v = this.effectScore(info, S);
					if (v > best) {
						[best, index] = [v, i];
					}
				});
				return index;
			},
			custom: (() => {
				const foe = (S, t) => t !== S.me && get.attitude(S.me, t) < 0;
				const mate = (S, t) => t !== S.me && get.attitude(S.me, t) > 0;
				const harmSign = (S, t) => (t === S.me ? -1 : foe(S, t) ? 1 : mate(S, t) ? -1 : 0);
				const gainSign = (S, t) => (t === S.me ? 1 : foe(S, t) ? -1 : mate(S, t) ? 1 : 0);
				const guard = t => Math.min(1.4, 1 + (t.getEquip("equip2") ? 0.2 : 0) + (t.countCards("h", "shan") ? 0.1 : 0));
				const dmg = (S, t, n) => {
					const s = harmSign(S, t);
					if (!s) {
						return 0;
					}
					const real = Math.min(n, t.hp);
					return s * (real * 1.8 + Math.max(0, n - t.hp) * 0.2 + (t.hp <= n ? 2.5 : 0)) * guard(t);
				};
				const lose = (S, t, n) => {
					const s = harmSign(S, t);
					if (!s) {
						return 0;
					}
					const real = Math.min(n, t.hp);
					return s * (real * 1.8 + Math.max(0, n - t.hp) * 0.2 + (t.hp <= n ? 2.5 : 0));
				};
				const draw = (S, t, n) => {
					const s = gainSign(S, t);
					if (!s) {
						return 0;
					}
					const over = Math.max(0, t.countCards("h") + n - t.getHandcardLimit());
					return s * (n - over * 0.5) * 0.9;
				};
				const heal = (S, t, n) => gainSign(S, t) * Math.min(n, t.maxHp - t.hp) * 1.6;
				const top = (list, n, fn) =>
					list
						.map(fn)
						.sort((a, b) => b - a)
						.slice(0, n)
						.reduce((s, v) => s + v, 0);
				const max = (list, fn) => (list.length ? Math.max(...list.map(fn)) : 0);
				const others = S => game.filterPlayer(p => p !== S.me);
				const skillsOf = t => t.getSkills(null, false, false).length;
				const friendly = S => [S.me, ...S.mates];

				return {
					// ————— 征伐 —————
					令一名角色交给你四张牌: function (S) {
						return max(S.foes, t => Math.min(4, t.countGainableCards(S.me, "he")) * 1.3);
					},
					令至多两名角色各交给你两张牌: function (S) {
						return 0.9 * top(S.foes, 2, t => Math.min(2, t.countGainableCards(S.me, "he")) * 1.3);
					},
					令所有其他角色各交给你一张牌: function (S) {
						return others(S).reduce((sum, t) => sum + Math.min(1, t.countGainableCards(S.me, "he")) * (foe(S, t) ? 1.3 : 0.4), 0);
					},
					令一名角色弃置六张牌: function (S) {
						return max(S.foes, t => Math.min(6, t.countDiscardableCards(t, "he")) * 0.9);
					},
					令至多两名角色各弃置四张牌: function (S) {
						return 0.85 * top(S.foes, 2, t => Math.min(4, t.countDiscardableCards(t, "he")) * 0.9);
					},
					令所有其他角色各弃置两张牌: function (S) {
						return others(S).reduce((sum, t) => sum + Math.min(2, t.countDiscardableCards(t, "he")) * (foe(S, t) ? 0.9 : 0.3), 0);
					},
					令任意名角色横置: function (S) {
						const gain = (S.foes.length - S.mates.length) * 0.8;
						if (gain <= 0) {
							return 0;
						}
						return gain * (S.me.countCards("h", card => ["fire", "thunder"].includes(get.nature(card))) ? 1 : 0.4);
					},
					令一名角色翻面: function (S) {
						return max(game.filterPlayer(), t => {
							if (t.hasSkillTag("noturn")) {
								return 0;
							}
							if (t.isTurnedOver()) {
								return gainSign(S, t) * 1.2;
							}
							return harmSign(S, t) * Math.min(5, get.threaten(t, S.me, t.hp) * 0.25);
						});
					},
					对一名角色造成2点伤害: function (S) {
						return max(S.foes, t => dmg(S, t, 2));
					},
					对一名角色造成2点雷电伤害: function (S) {
						return max(S.foes, t => dmg(S, t, 2) * (S.chain > 0 ? 1.2 : 1));
					},
					对一名角色造成2点火焰伤害: function (S) {
						return max(S.foes, t => dmg(S, t, 2) * (S.chain > 0 ? 1.2 : 1));
					},
					对至多两名角色各造成1点伤害: function (S) {
						return 0.85 * top(S.foes, 2, t => dmg(S, t, 1));
					},
					对至多两名角色各造成1点雷电伤害: function (S) {
						return 0.85 * top(S.foes, 2, t => dmg(S, t, 1)) * (S.chain > 0 ? 1.2 : 1);
					},
					对至多两名角色各造成1点火焰伤害: function (S) {
						return 0.85 * top(S.foes, 2, t => dmg(S, t, 1)) * (S.chain > 0 ? 1.2 : 1);
					},
					对所有其他角色各造成1点伤害: function (S) {
						return others(S).reduce((sum, t) => sum + dmg(S, t, 1), 0);
					},
					对所有其他角色各造成1点雷电伤害: function (S) {
						return others(S).reduce((sum, t) => sum + dmg(S, t, 1) * (S.chain > 0 ? 1.2 : 1), 0);
					},
					对所有其他角色各造成1点火焰伤害: function (S) {
						return others(S).reduce((sum, t) => sum + dmg(S, t, 1) * (S.chain > 0 ? 1.2 : 1), 0);
					},
					令一名角色失去2点体力: function (S) {
						return max(S.foes, t => lose(S, t, 2));
					},
					令至多两名角色各失去1点体力: function (S) {
						return 0.85 * top(S.foes, 2, t => lose(S, t, 1));
					},
					令所有其他角色各失去1点体力: function (S) {
						return others(S).reduce((sum, t) => sum + lose(S, t, 1), 0);
					},
					令一名角色减少2点体力上限: function (S) {
						return max(S.foes, t => Math.min(2, t.maxHp - 1) * (t.maxHp >= 4 ? 1.6 : 1.2));
					},
					令至多两名角色各减少1点体力上限: function (S) {
						return 0.85 * top(S.foes, 2, t => (t.maxHp >= 4 ? 1.6 : 1.2));
					},
					令所有其他角色各减少1点体力上限: function (S) {
						return others(S).reduce((sum, t) => sum + (foe(S, t) ? (t.maxHp >= 4 ? 1.6 : 1.2) : -0.8), 0);
					},
					令一名角色随机失去两个技能: function (S) {
						return max(S.foes, t => (skillsOf(t) >= 4 ? 3 : 1.5));
					},
					令至多两名角色各随机失去一个技能: function (S) {
						return 0.9 * top(S.foes, 2, t => (skillsOf(t) >= 3 ? 1.8 : 0.8));
					},
					"获得一张【火攻】、四张花色不同的随机牌": function (S) {
						return this.cardValue("huogong", S) + this.bundle({ "||null": 4 }, S) * 0.9;
					},

					// ————— 宁息 —————
					令一名角色摸六张牌: function (S) {
						return max(friendly(S), t => draw(S, t, 6));
					},
					令至多两名角色各摸四张牌: function (S) {
						return 1.1 * top(friendly(S), 2, t => draw(S, t, 4));
					},
					令所有角色各摸两张牌: function (S) {
						return game.filterPlayer().reduce((sum, t) => sum + draw(S, t, 2), 0);
					},
					令一名角色回复3点体力: function (S) {
						return max(friendly(S), t => heal(S, t, 3));
					},
					令至多两名角色各回复2点体力: function (S) {
						return 1.1 * top(friendly(S), 2, t => heal(S, t, 2));
					},
					令所有角色各回复1点体力: function (S) {
						return game.filterPlayer().reduce((sum, t) => sum + heal(S, t, 1), 0);
					},
					令一名角色增加2点体力上限: function (S) {
						return max(friendly(S), t => (t === S.me ? 2 : 1.6));
					},
					令至多两名角色各增加1点体力上限: function (S) {
						return 0.7 * top(friendly(S), 2, t => (t === S.me ? 1.5 : 1.2));
					},
					令所有角色各增加1点体力上限: function (S) {
						return game.filterPlayer().reduce((sum, t) => sum + gainSign(S, t), 0);
					},
					"摸牌阶段额定摸牌数+2": function () {
						return 2.2;
					},
					"使用【杀】次数上限+4": function (S) {
						return Math.min(4, S.me.countCards("h", "sha") + 1) * 0.35;
					},
					"手牌上限+4": function (S) {
						return S.hand >= S.maxHp ? 2 : 1.2;
					},

					// ————— 混沌 —————
					"获得三张基本牌、三张锦囊牌": function (S) {
						return this.bundle({ "||null": 6 }, S);
					},
					获得六张基本牌: function (S) {
						return this.bundle({ "||null": 6 }, S) * 0.85;
					},
					"获得三张基本牌、两张装备牌": function (S) {
						return this.bundle({ "||null": 5 }, S) * 0.9;
					},
					获得四张装备牌: function (S) {
						return this.bundle({ "||null": 4 }, S) * (S.equipFull ? 0.55 : 0.85);
					},
					"获得三张锦囊牌、两张装备牌": function (S) {
						return this.bundle({ "||null": 5 }, S);
					},
					获得五张锦囊牌: function (S) {
						return this.bundle({ "||null": 5 }, S) * 0.95;
					},
					获得五张普通锦囊牌: function (S) {
						return this.bundle({ "||null": 5 }, S);
					},
					获得五张延时锦囊牌: function (S) {
						return this.bundle({ "||null": 5 }, S) * 0.8;
					},
					"弃置所有手牌，获得两倍的基本牌、锦囊牌或装备": function (S) {
						if (S.hand < 4) {
							return 0;
						}
						const value = S.me.getCards("h").reduce((sum, card) => sum + this.cardValue(card.name, S), 0);
						return Math.max(0, S.hand * 2 - value) * 0.8;
					},
					"选择任意名其他角色，从这些角色的每个区域里各随机获得一张牌": function (S) {
						return top(S.foes, 3, t => {
							if (!t.countGainableCards(S.me, "hej")) {
								return 0;
							}
							return 1.2 + (t.countCards("e") ? 1.2 : 0) + (t.countCards("j") ? 0.8 : 0);
						});
					},
					"选择至少两名角色，令这些角色顺时针各视为对你此法选择的剩余角色使用一张【杀】": function (S) {
						const n = S.foes.length;
						if (n < 2) {
							return 0;
						}
						return Math.min(4.5, 0.9 * n * (n - 1));
					},
					"选择一名角色，令其对其余所有角色连续使用六张随机普通锦囊牌": function (S) {
						if (S.foes.length < 2) {
							return 0;
						}
						return 1.5 * S.foes.length * (S.mates.length === 0 ? 1.2 : 0.8);
					},
					"选择一名角色，令其对其余所有角色连续使用六张同名普通锦囊牌": function (S) {
						if (S.foes.length < 2) {
							return 0;
						}
						return 1.5 * S.foes.length * (S.mates.length === 0 ? 1.2 : 0.8);
					},
					"选择失去任意个技能，然后获得三倍数量的技能": function (S) {
						if (S.me.hasSkill("jlsg_zhuxing") || S.me.hasSkill("jlsg_lingze")) {
							return 0;
						}
						const list = S.me.getSkills(null, false, false).filter(skill => !get.info(skill)?.charlotte && get.skillRank(skill) <= 2);
						if (!list.length) {
							return 0;
						}
						return 2.3 * Math.min(list.length, 3);
					},
					"选择任意名角色，令这些角色各随机失去一个非初始技能，然后随机获得两个技能": function (S) {
						return Math.min(6, 2.2 * friendly(S).length);
					},
					"连续进行六次判定，结果为：红桃，增加1点体力上限并回复1点体力；黑桃，失去1点体力；梅花，随机弃置一点手牌；方片，摸四张牌": function (S) {
						if (S.hp <= 2) {
							return 0;
						}
						return 3 + (S.hand >= 2 ? 0.5 : 0);
					},
					"连续进行六次判定，结果为：红桃，摸牌数+1；黑桃，失去1点体力；梅花，手牌上限+1；方片，使用【杀】次数上限+1": function (S) {
						return S.hp <= 1 ? 0 : 3.5;
					},
					"选择任意名角色，令这些角色各进行一次【闪电】判定": function (S) {
						return S.foes.length * (S.chain > 0 ? 0.9 : 0.6);
					},
				};
			})(),
			TYPE_NAME: { 征伐: 0, 宁息: 1, 混沌: 2 },
			pool(type) {
				return Object.values(get.info("jlsg_lingze").getEffects[type]);
			},
			veto(S) {
				return {
					征伐: false,
					宁息: false,
					混沌: S.hp <= 2 || S.mates.length === 0 || (S.foes.length <= 1 && S.hp >= 3 && S.teamHpDiff >= 2),
				};
			},
			typeRule(S, veto) {
				const pick = type => (veto[type] ? null : type);
				if (S.trigger?.name !== "damageBegin2") {
					if (S.lost >= 2 || S.hp <= 2) {
						return pick("宁息");
					} else if (S.foes.length >= 2 && S.mates.length <= 1 && S.hp >= 3) {
						return pick("征伐");
					} else if (S.hand <= 2 || S.skills <= 2) {
						return pick("混沌");
					} else if (S.foeLow >= 2 || S.foeRich >= 6) {
						return pick("征伐");
					} else if (S.lost === 0 && S.hand >= 3 && S.inRange >= 1) {
						return pick("征伐");
					}
					return pick("宁息");
				} else if (S.lost >= 2) {
					return pick("宁息");
				} else if (S.victimAlly) {
					return pick("宁息");
				} else if (S.victimHp <= S.damage) {
					return pick("宁息");
				} else if (S.victimFoe && S.victimHp - S.damage <= 2) {
					return pick("征伐");
				}
				return pick("征伐");
			},
			typeValue(type, S, veto) {
				if (veto[type]) {
					return -Infinity;
				}
				let value = this.poolEV(this.pool(type), S);
				if (type === "混沌") {
					value *= 1 - 0.25 * Math.min(1, 2 / S.hp);
					if (S.teamHpDiff >= 2 && !S.canKill) {
						value *= 0.5;
					} else if (S.teamHpDiff <= -2 && S.hp >= 3) {
						value *= 1.15;
					}
				} else if (type === "宁息" && S.lost === 0 && S.hand >= S.maxHp && S.equipFull) {
					value *= 0.6;
				} else if (type === "征伐" && S.foes.length === 0) {
					value *= 0.5;
				}
				return value;
			},
			pickType(S) {
				const veto = this.veto(S);
				const rule = this.typeRule(S, veto);
				if (rule) {
					return this.TYPE_NAME[rule];
				}
				const order = Object.keys(this.TYPE_NAME);
				const list = order.map(type => [type, this.typeValue(type, S, veto)]).sort((a, b) => b[1] - a[1]);
				if (list[0][1] === -Infinity) {
					return this.TYPE_NAME["宁息"];
				}
				const near = list.filter(([, value]) => value > -Infinity && list[0][1] - value < 0.4).map(([type]) => type);
				return this.TYPE_NAME[order.find(type => near.includes(type))];
			},
		},
		subSkill: {
			buff: {
				charlotte: true,
				init(player, skill) {
					player.setStorage(
						skill,
						{
							shaUsable: 0,
							maxHandcard: 0,
							draw: 0,
						},
						true
					);
				},
				onremove: true,
				mod: {
					maxHandcard(player, num) {
						return num + (player.storage?.jlsg_lingze_buff?.maxHandcard ?? 0);
					},
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + (player.storage?.jlsg_lingze_buff?.shaUsable ?? 0);
						}
					},
				},
				mark: true,
				marktext: "愿",
				intro: {
					mark(dialog, storage) {
						const addNewRow = lib.element.dialog.addNewRow.bind(dialog),
							itemContainerCss = { height: "20px" },
							map = {
								shaUsable: "使用杀次数",
								maxHandcard: "手牌上限",
								draw: "额定摸牌数",
							};
						if (get.is.phoneLayout()) {
							dialog.classList.add("fullheight");
						}
						dialog.css({ width: "20%" });
						for (let i in storage) {
							let num = storage[i];
							if (num <= 0) {
								continue;
							}
							let list = [
								{ item: map[i], ratio: 0.8, itemContainerCss },
								{ item: "+" + num, ratio: 0.5, itemContainerCss },
							];
							addNewRow(...list);
						}
					},
				},
				trigger: {
					player: "phaseDrawBegin1",
				},
				filter(event, player) {
					return !event.numFixed && player.storage?.jlsg_lingze_buff?.draw > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.storage.jlsg_lingze_buff.draw;
				},
			},
		},
	},
	jlsg_hanshuang: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "damageBegin3",
		},
		filter: event => event.num > 0,
		async cost(event, trigger, player) {
			const { player: target, source, card } = trigger,
				[SUB, ADD] = ["减伤", "加伤"],
				list = ["加伤", "减伤", "cancel2"],
				num = player.getRoundHistory("useSkill", evt => evt.skill == "jlsg_hanshuang" && evt.targets?.includes(trigger.player)).length + 1;
			let prompt = `${get.translation(target)}即将受到${source ? "来自" + get.translation(source) : "无来源"}的${trigger.num}点伤害，你可以选择一项：`;
			const choiceTexts = [`1.令其摸${get.cnNumber(num)}张牌并令此次伤害+${num}`, `2.令其弃置${get.cnNumber(num)}张牌并令此次伤害-${num}`];
			if (target.countDiscardableCards(target, "he") < num) {
				list.remove("减伤");
				choiceTexts[1] = `<span style="text-decoration: line-through;">${choiceTexts[1]}</span>`;
			}
			choiceTexts.forEach(text => (prompt += "<br>" + text));
			const result = await player
				.chooseControl(list)
				.set("prompt", get.prompt("jlsg_hanshuang", target))
				.set("prompt2", prompt)
				.set("ai", () => get.event().choice)
				.set(
					"choice",
					(() => {
						const damageEff = get.damageEffect(target, source, player, trigger.nature),
							guohe = get.effect(target, { name: "guohe_copy2" }, target, player) * num,
							draw = get.effect(target, { name: "draw" }, target, player) * num;
						const canFilterDamage = target.hasSkillTag("filterDamage", null, {
							player: source,
							card,
						});
						if (damageEff > 0) {
							if (!canFilterDamage && (target.getHp() <= trigger.num + num || guohe < draw)) {
								return ADD;
							} else {
								if (get.attitude(player, target) > 0 && (damageEff === 0 || canFilterDamage)) {
									return ADD;
								}
								if (target.getHp() + target.countCards("hs", card => target.canSaveCard(card, target)) > trigger.num + 1 && !list.includes(SUB)) {
									return ADD;
								}
							}
						} else {
							if (get.attitude(player, target) > 0) {
								if (damageEff === 0 || canFilterDamage) {
									return ADD;
								}
								if (target.getHp() + target.countCards("hs", card => target.canSaveCard(card, target)) > trigger.num + num && draw > guohe) {
									return ADD;
								} else {
									const discardableCards = target.getDiscardableCards(target, "he");
									if ((discardableCards.length >= trigger.num || trigger.num >= target.getHp() || discardableCards.reduce((sum, card) => sum + target.getUseValue(card), 0) > Math.abs(guohe)) && list.includes(SUB)) {
										return SUB;
									}
								}
							} else if (target.hasSkillTag("maixie") && trigger.num === 1 && damageEff < -20 && list.includes(SUB)) {
								return SUB;
							}
						}
						return "cancel2";
					})()
				)
				.forResult();
			if (result.control !== "cancel2") {
				event.result = {
					bool: true,
					targets: [target],
					cost_data: {
						control: result.control,
						num,
					},
				};
			}
		},
		async content(event, trigger, player) {
			const { control, num } = event.cost_data,
				{ player: target } = trigger;
			if (control === "减伤") {
				await target.chooseToDiscard(num, true, "he");
				game.log(player, "令此伤害", `#y-${num}`);
				trigger.num -= Math.min(num, trigger.num);
			} else {
				await target.draw(num);
				game.log(player, "令此伤害", `#y+${num}`);
				trigger.num += num;
			}
			await game.delayx();
		},
	},
	jlsg_liluan: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["loseBefore", "drawBefore"],
		},
		usable: 1,
		filter(event, player) {
			if (!event.player.isIn()) {
				return false;
			}
			if (event.name == "lose") {
				if (event.type != "discard") {
					return false;
				}
				return event.cards.some(card => {
					if (get.owner(card) != event.player) {
						return false;
					}
					return ["h", "e"].includes(get.position(card));
				});
			} else {
				return event.num > 0;
			}
		},
		async cost(event, trigger, player) {
			const { player: target } = trigger,
				num =
					trigger.name == "lose"
						? trigger.cards.filter(card => {
								if (get.owner(card) != target) {
									return false;
								}
								return ["h", "e"].includes(get.position(card));
							}).length
						: trigger.num;
			const prompt = `${get.translation(target)}即将${trigger.name == "lose" ? "弃置" : "摸"}${get.cnNumber(num)}张牌，是否取消此操作改为其以外的角色各${trigger.name == "lose" ? "随机弃置" : "摸"}一张牌？`;
			event.result = await player
				.chooseBool()
				.set("prompt", get.prompt("jlsg_liluan", target))
				.set("prompt2", prompt)
				.set("ai", (event, player) => {
					const trigger = event.getTrigger(),
						target = event.getTrigger().player;
					const targetEff = get.effect(target, { name: trigger.name == "lose" ? "guohe_copy2" : "draw" }, target, player) * get.event().num,
						sumEff = game.filterPlayer(current => current != target).reduce((sum, current) => sum + get.effect(current, { name: trigger.name == "lose" ? "guohe_copy2" : "draw" }, current, player), 0);
					return targetEff < sumEff;
				})
				.set("num", num)
				.forResult();
			event.result.targets = [target];
		},
		async content(event, trigger, player) {
			const { player: target } = trigger,
				targets = game.filterPlayer(current => current != target).sortBySeat(_status.currentPhase);
			if (trigger.name == "lose") {
				game.log(player, "取消了", target, "的弃牌");
				trigger.cards = trigger.cards.filter(card => {
					if (get.owner(card) == target) {
						return false;
					}
					return !["h", "e"].includes(get.position(card));
				});
				if (!trigger.cards.length) {
					trigger.cancel();
				}
				const lose_list = [];
				for (let current of targets) {
					const cards = current.getDiscardableCards(current, "he");
					if (cards.length) {
						lose_list.add([current, cards.randomGets(1)]);
					}
				}
				await game.loseAsync({ lose_list }).setContent("discardMultiple");
			} else {
				trigger.cancel();
				game.log(player, "取消了", target, "的摸牌");
				await game.asyncDraw(targets);
			}
		},
	},
	jlsg_zhanyue: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCardToPlayered",
		},
		filter(event, player) {
			if (event.targets.length > 1) {
				return false;
			}
			// 描述限定“仅指定一名其他角色为目标”，目标中不能有你
			if (event.targets[0] == player) {
				return false;
			}
			return event.card.name == "sha";
		},
		async cost(event, trigger, player) {
			const [target] = trigger.targets;
			const list = { next: [], previous: [] };
			let next = target,
				previous = target;
			for (let i = 0; i < 2; i++) {
				next = next.getNext();
				previous = previous.getPrevious();
				list.next.add(next);
				list.previous.add(previous);
			}
			if (list.next[0] == player) {
				list.next = [null, null];
			}
			if (list.previous[0] == player) {
				list.previous = [null, null];
			}
			const targetsx = list.next.reverse().concat(list.previous);
			let str = "";
			if (targetsx.filter(i => i && i != player).unique().length) {
				str = `令至多两名其他角色也成为此【杀】的目标，连同${get.translation(target)}在内的这些目标座次须连续且其中不能有你，然后`;
			}
			str += "令此【杀】无视防具、不计入次数限制，且造成的伤害改为目标角色一半的体力值（向上取整），此【杀】结算后，你摸此【杀】造成伤害总数的牌";
			event.result = await player
				.chooseTarget([0, 2], `###${get.prompt("jlsg_zhanyue")}###${str}`)
				.set("targetsx", targetsx)
				.set(
					"cardx",
					(function () {
						if (!trigger.card.storage?.jlsg_zhanyue) {
							if (!trigger.card.storage) {
								trigger.card.storage = {};
							}
							trigger.card.storage.jlsg_zhanyue = true;
						}
						return trigger.card;
					})()
				)
				.set("complexTarget", true)
				.set("filterTarget", (card, player, target) => {
					if (target == player) {
						return false;
					}
					const list = get.event().targetsx;
					if (!list.includes(target)) {
						return false;
					}
					if (ui.selected.targets.length) {
						return ui.selected.targets.some(current => {
							const curIndex = list.indexOf(current),
								tarIndex = list.indexOf(target);
							return Math.abs(curIndex - tarIndex) == 1;
						});
					}
					return list.slice(1, 3).includes(target);
				})
				.set("ai", target => {
					const event = get.event(),
						player = get.player();
					const card = get.event().cardx;
					return get.effect(target, card, player, player);
				})
				.set("filterOk", () => {
					const event = get.event(),
						player = get.player(),
						target = event.getTrigger().targets[0],
						card = event.cardx;
					if (_status.connectMode && !player.isAuto) {
						return true;
					} else if (!_status.auto) {
						return true;
					}
					return get.effect(target, card, player, player) > 0;
				})
				.set("custom", {
					add: {},
					replace: {
						target(target) {
							const event = get.event();
							if (!event.isMine()) {
								return;
							}
							if (target.classList.contains("selectable") == false) {
								return;
							}
							if (target.classList.contains("selected")) {
								ui.selected.targets.remove(target);
								target.classList.remove("selected");
								if (_status.multitarget || event.complexSelect || event.complexTarget) {
									game.uncheck();
									game.check();
								}
							} else {
								target.classList.add("selected");
								ui.selected.targets.add(target);
							}
							game.check();
						},
					},
				})
				.forResult();
			delete trigger.card.storage.jlsg_zhanyue;
			if (event.result.bool) {
				event.result.targets.unshift(target);
				event.result.targets.sortBySeat(_status.currentPhase);
			}
		},
		async content(event, trigger, player) {
			const targets = event.targets.slice().removeArray(trigger.targets).sortBySeat();
			if (targets.length) {
				game.log(targets, `成为了`, trigger.card, "的额外目标");
				trigger.targets.addArray(targets);
			}
			if (!trigger.card.storage?.jlsg_zhanyue) {
				if (!trigger.card.storage) {
					trigger.card.storage = {};
				}
				trigger.card.storage.jlsg_zhanyue = true;
			}
			if (trigger.addCount !== false) {
				trigger.addCount = false;
				player.getStat().card.sha--;
			}
			const zhanyueCard = trigger.card;
			player
				.when({ player: "useCardAfter" })
				.filter(evt => evt.card == zhanyueCard)
				.then(async (event, trigger, player) => {
					const num = player
						.getHistory("sourceDamage", evt => {
							return evt.card == zhanyueCard;
						})
						.reduce((sum, evt) => sum + evt.num, 0);
					if (num > 0) {
						await player.draw(num);
					}
					// 本次【杀】结算结束后清除标记，避免永久污染该实体牌
					if (zhanyueCard.storage) {
						delete zhanyueCard.storage.jlsg_zhanyue;
					}
				});
		},
		group: ["jlsg_zhanyue_damage"],
		subSkill: {
			damage: {
				sourceSkill: "jlsg_zhanyue",
				sub: true,
				audio: false,
				trigger: {
					source: "damageBegin4",
				},
				filter(event, player) {
					if (!event.card) {
						return false;
					}
					return event.card.name == "sha" && event.card.storage?.jlsg_zhanyue;
				},
				charlotte: true,
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const num = Math.ceil(trigger.player.getHp() / 2);
					if (num > 0) {
						trigger.num = num;
					}
				},
			},
		},
		ai: {
			unequip: true,
			unequip_ai: true,
			skillTagFilter(player, tag, arg) {
				if (!arg?.card?.storage?.jlsg_zhanyue) {
					return false;
				}
			},
			effect: {
				player(card, player, target) {
					if (card.storage?.jlsg_zhanyue) {
						return;
					}
					if (
						!target ||
						target.hasSkillTag("filterDamage", null, {
							player: player,
							card: card,
						})
					) {
						return;
					}
					const num = Math.ceil(target.getHp() / 2);
					if (num > 0) {
						return [1, Math.log(num) / 2, 1, -Math.log(num) / 2];
					}
				},
			},
		},
	},
	jlsg_fengtian: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return event.player != player && player.countDiscardableCards(player, "he");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard("he")
				.set("prompt", get.prompt2("jlsg_fengtian", trigger.player))
				.set("ai", card => {
					const target = get.event().target,
						player = get.player(),
						phaseList = get.event().phaseList;
					if (get.attitude(player, target) > 0) {
						return 0;
					}
					let value = lib.jlsg.ai.aiSpendCardScore(card, player) - 7;
					if (!phaseList.length) {
						value -= 3;
					} else {
						value += Math.min(3, phaseList.length);
					}
					if (get.effect(target, get.autoViewAs({ name: "sha" }, []), player, player) > 0) {
						value += 2;
					}
					if (card.name == "sha") {
						value += target.getSkills(null, false).length / 2;
					}
					return value;
				})
				.set("target", trigger.player)
				.set(
					"phaseList",
					trigger.phaseList.filter(i => {
						return ["phaseDraw", "phaseUse", "phaseDiscard"].includes(i);
					})
				)
				.set("chooseonly", true)
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cards: [card],
			} = event;
			await player.discard(card);
			target.addTempSkill("jlsg_fengtian_effect", { global: ["phaseAfter", "phaseBefore"] });
			const storage = target.getStorage("jlsg_fengtian_effect", new Map());
			if (!storage.has(player)) {
				storage.set(player, { draw: false, discard: false, useCard: [] });
			}
			if (get.name(card) == "sha") {
				target.addSkillBlocker("jlsg_fengtian_effect");
			}
			target.setStorage("jlsg_fengtian_effect", storage, true);
		},
		group: ["jlsg_fengtian_sha"],
		subSkill: {
			sha: {
				sourceSkill: "jlsg_fengtian",
				sub: true,
				audio: "jlsg_fengtian",
				trigger: {
					global: ["drawAfter", "useCardAfter", "loseAfter", "loseAsyncAfter"],
				},
				getIndex(event, player) {
					if (["useCard", "draw"].includes(event.name)) {
						return [event.player];
					}
					if (event.getl && typeof event.getl == "function") {
						return game.filterPlayer(current => event.getl(current).cards2?.length).sortBySeat();
					}
					return [];
				},
				filter(event, player, name, target) {
					if (!target?.getStorage("jlsg_fengtian_effect", new Map())?.has?.(player)) {
						return false;
					}
					const record = target.getStorage("jlsg_fengtian_effect").get(player);
					if (event.name == "useCard") {
						return !record.useCard.includes(event.card.name);
					} else if (event.name == "draw") {
						return !record.draw;
					}
					return event.type == "discard" && !record.discard;
				},
				forced: true,
				logTarget(event, player, name, target) {
					return [target];
				},
				async content(event, trigger, player) {
					const {
						targets: [target],
					} = event;
					const storage = target.getStorage("jlsg_fengtian_effect");
					const record = storage.get(player);
					switch (trigger.name) {
						case "useCard":
							record.useCard.add(trigger.card.name);
							break;
						case "draw":
							record.draw = true;
							break;
						default:
							record.discard = true;
							break;
					}
					storage.set(player, record);
					target.setStorage("jlsg_fengtian_effect", storage, true);
					const sha = get.autoViewAs({ name: "sha" }, []);
					if (player.canUse(sha, target, false)) {
						await player.useCard(sha, target);
					}
				},
			},
			effect: {
				sourceSkill: "jlsg_fengtian",
				sub: true,
				audio: false,
				intro: {
					nocount: true,
					content(storage, player) {
						const players = [],
							records = { draw: false, discard: false, useCard: [] };
						for (const [target, record] of storage) {
							players.add(target);
							if (record.draw && !records.draw) {
								records.draw = true;
							}
							if (record.discard && !records.discard) {
								records.discard = true;
							}
							if (record.useCard.length) {
								records.useCard.addArray(record.useCard);
							}
						}
						records.useCard.sort(lib.sort.card);
						let str = `已被${get.translation(players)}封印<br>
									已使用牌：${records.useCard.length ? get.translation(records.useCard) : "无"}<br>
									摸牌：${records.draw ? "是" : "否"}<br>
									弃牌：${records.discard ? "是" : "否"}`;
						if (player.hasStorage("skill_blocker", "jlsg_fengtian_effect")) {
							const list = player.getSkills(null, false, false).filter(function (i) {
								return get.info("jlsg_fengtian_effect").skillBlocker(i, player);
							});
							if (list.length) {
								str += `<br>已失效技能：${get.translation(list)}`;
							}
						}
						return str;
					},
				},
				onremove(player, skill) {
					player.removeStorage(skill);
					player.removeSkillBlocker(skill);
				},
				skillBlocker(skill) {
					const info = get.info(skill);
					return !info.charlotte && !info.persevereSkill;
				},
				trigger: {
					source: "damageSource",
				},
				filter(event, player) {
					return player.getStorage("jlsg_fengtian_effect", new Map()).has(event.player);
				},
				charlotte: true,
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const storage = player.getStorage(event.name, new Map());
					storage.delete(trigger.player);
					player.setStorage(event.name, storage, true);
					if (!storage.size) {
						player.removeSkill(event.name);
					}
				},
			},
		},
	},
	jlsg_zhanhun: {
		audio: "ext:极略/audio/skill:2",
		get trigger() {
			return lib.jlsg.debuffSkill.trigger;
		},
		filter(event, player) {
			if (event.name === "loseHp" && event.getParent().name === "jlsg_zhanhun") {
				return false;
			}
			// 描述限定“其他角色施加的负面效果前”，参照同包玲珑排除自身来源
			if (event.name == "damage") {
				if (!event.source || event.source == player) {
					return false;
				}
			} else if (event.getParent()?.player == player) {
				return false;
			}
			return lib.jlsg.debuffSkill.filter.apply(this, arguments);
		},
		forced: true,
		async content(event, trigger, player) {
			let key = lib.jlsg.debuffSkill.translate[trigger.name];
			const { str } = lib.jlsg.debuffSkill.getInfo(trigger, player, key);
			if (trigger.name == "changeSkills") {
				trigger.removeSkill = [];
			} else if (trigger.name == "lose") {
				trigger.cards = trigger.cards.filter(card => {
					if (get.owner(card) == player) {
						return false;
					}
					return !["h", "e"].includes(get.position(card));
				});
				if (!trigger.cards.length) {
					trigger.cancel();
				}
			} else {
				trigger.cancel();
			}
			game.log(player, "取消了", `#y${str}`);
			player.addTempSkill("jlsg_zhanhun_used");
			let storage = player.getStorage("jlsg_zhanhun_used", 0);
			player.setStorage("jlsg_zhanhun_used", ++storage, true);
			const num = (storage || 1) - 1;
			if (num > 0) {
				await player.loseHp(num);
			}
			const result = await player.draw(2).forResult();
			const cards = result.cards;
			if (!cards?.some(card => ["black", "red"].includes(get.color(card)))) {
				return;
			} else if (cards?.length != 2) {
				return;
			}
			let suits = cards.map(card => get.color(card)).sort(),
				nature;
			if (suits[0] == "black") {
				if (suits[1] == "black") {
					nature = "thunder";
				}
			} else {
				nature = "fire";
			}
			const sha = get.autoViewAs({ name: "sha", nature }, []);
			if (player.hasUseTarget(sha, false)) {
				await player.chooseUseTarget(sha, "nodistance");
			}
		},
		group: "jlsg_zhanhun_sha",
		subSkill: {
			used: {
				charlotte: true,
				onremove: true,
				mark: "战",
				intro: {
					name: "战魂",
					content: "本回合已发动#次",
				},
			},
			sha: {
				audio: "jlsg_zhanhun",
				trigger: {
					source: "damageBegin2",
				},
				filter(event, player) {
					if (event.player == player) {
						return false;
					}
					return event.card?.name == "sha" && event.player.hp >= player.hp;
				},
				forced: true,
				async content(event, trigger, player) {
					await player.recover(1);
				},
				ai: {
					player(card, player, target) {
						if (player == target) {
							return;
						} else if (card?.name != "sha") {
							return;
						} else if (player.isHealthy()) {
							return;
						} else if (target.hp < player.hp) {
							return;
						}
						return [1, 2];
					},
				},
			},
		},
		ai: {
			maixie: true,
			maixie_defend: true,
			effect: {
				target(card, player, target) {
					if (player == target) {
						return;
					}
					let num = -(player.storage.jlsg_zhanhun_used || 1) + 1;
					num += target.hasUseTarget("sha") ? 3 : 1;
					if (card.name == "tiesuo") {
						return [1, 0, 0, num];
					}
					if (card.name == "guohe") {
						return [1, 0, 0, num];
					}
					if (get.tag(card, "damage")) {
						return [1, 0, 0, num];
					}
					if (get.name(card) == "guohe") {
						return [1, 0, 0, num];
					}
					if (get.name(card) == "tiesuo" && !target.isLinked()) {
						return [1, 0, 0, num];
					}
				},
			},
		},
	},
	jlsg_qixian: {
		unique: true,
		derivation: ["jlsg_qixian_faq"],
		init(player, skill) {
			if (!_status.gameStarted || !player.hasSkill(skill) || player.isTempBanned(skill)) {
				return;
			}
			const next = game.createEvent("jlsg_qixian_start", false, get.event());
			next.player = player;
			next.skill = "jlsg_qixian_start";
			next.setContent(get.info("jlsg_qixian_start").content);
		},
		audio: "ext:极略/audio/skill:7",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return player.getStorage("jlsg_qixian")?.list?.length;
		},
		direct: true,
		chooseButton: {
			dialog(event, player) {
				const storage = player.getStorage("jlsg_qixian", {
						count: 0,
						list: Array.from({ length: 7 }, (v, i) => Object.keys(get.info("jlsg_qixian").effects).flat()[i]),
					}),
					dialog = ui.create.dialog("七弦：请选择要调换位置的两个音弦");
				const list = storage.list.map(i => {
					let pinyin = get.pinyin(i)[0];
					if (i == "角") {
						pinyin = "jué";
					}
					return `jlsg_qixian_${pinyin}`;
				});
				dialog.addText("1—————————————————7", true);
				dialog.add([
					list.map((v, i) => [i + 1, "", v]),
					(item, type, position, noclick, node) => {
						let showCard = [item[0], item[1], `${item[2]}`];
						node = ui.create.buttonPresets.vcard(showCard, type, position, noclick);
						node.classList.add("decade-card");
						node.style.backgroundImage = `url("${lib.assetURL}extension/极略/image/card/${item[2]}.png")`;
						node.node.info.innerHTML = `<span style = "color:#ffffff">${item[0]}</span>`;
						node.node.info.style["font-size"] = "20px";
						node._link = node.link = item;
						node._customintro = uiintro => {
							uiintro.add(get.translation(node._link[2]));
							uiintro.addText(`此为第${get.cnNumber(node._link[0], true)}点体力上限`);
							return uiintro;
						};
						return node;
					},
				]);
				return dialog;
			},
			select: [2, 2],
			check(button) {
				const player = get.player();
				const max = get.order("jlsg_qixian", player) - 5;
				if (max > 0) {
					const bestMatch = get.info("jlsg_qixian").bestMatch,
						list = player.getStorage("jlsg_qixian", {}).list;
					if (!list?.length) {
						return 0;
					}
					const indexList = list.map((v, i) => {
						return Math.abs(bestMatch.indexOf(v) - i);
					});
					let maxIndex = indexList.indexOf(max);
					let originIndex = bestMatch.indexOf(list[maxIndex]);
					return [maxIndex, originIndex].includes(button.link[0] - 1);
				}
				return 0;
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_qixian_backup"));
				backup.links = links;
				return backup;
			},
			prompt: () => "是否调换选中弦音位置",
		},
		get effects() {
			const result = {
				宫: {
					red: {
						piano: {
							str: "随机属性+1",
							key() {
								return ["maxHandcard", "draw", "shaUsable", "maxHp", "attack"].randomGet();
							},
							prompt(key) {
								const translate = {
									maxHandcard: "手牌上限",
									draw: "额定摸牌数",
									shaUsable: "使用【杀】的次数上限",
									maxHp: "血量上限",
									attack: "攻击范围",
								}[key];
								return `${translate}+1`;
							},
						},
						forte: {
							str: "随机属性+1，获得一个与此属性有关的技能",
							key(player) {
								let key = ["maxHandcard", "draw", "shaUsable", "maxHp", "attack"].randomGet();
								let skill = get.info("jlsg_qixian").getSkills(key, player);
								return { key, skill: skill };
							},
							prompt(key) {
								const translate = {
									maxHandcard: "手牌上限",
									draw: "额定摸牌数",
									shaUsable: "使用【杀】的次数上限",
									maxHp: "血量上限",
									attack: "攻击范围",
								}[key["key"]];
								return `${translate}+1，获得${get.poptip(key["skill"])}`;
							},
						},
						content: async function (event, trigger, player) {
							let key, skill;
							if (typeof event.key == "string") {
								key = event.key;
							} else if (typeof event.key == "object") {
								key = event.key.key;
								skill = event.key.skill;
							}
							if (key == "maxHp") {
								await event.target.gainMaxHp(1);
							} else {
								event.target.addSkill("jlsg_qixian_buff");
								event.target.storage.jlsg_qixian_buff[key]++;
								event.target.markSkill("jlsg_qixian_buff");
							}
							if (skill) {
								await event.target.addSkills(skill);
							}
						},
						ai(volume, key, player, target) {
							const att = get.attitude(player, target);
							if (["maxHandcard", "shaUsable", "attack"].includes(key)) {
								return att * target.countCards("h");
							} else if (key == "draw") {
								return att * (10 - target.countCards("h"));
							} else if (key == "maxHp") {
								if (target == player) {
									if (player.maxHp < 7) {
										return 114514;
									}
									return -1919810;
								}
								return att * (10 - target.maxHp);
							}
							return att;
						},
					},
					black: {
						piano: {
							str: "下次造成的伤害-1",
							key: "filterDamage",
						},
						forte: {
							str: "将武将牌翻至背面",
							key: "turnOver",
						},
						content: async function (event, trigger, player) {
							if (event.key == "filterDamage") {
								await event.target.addSkill("jlsg_qixian_debuff");
								event.target.storage.jlsg_qixian_debuff[event.key]++;
								event.target.markSkill("jlsg_qixian_debuff");
							} else {
								await event.target.turnOver(true);
							}
						},
						ai(volume, key, player, target) {
							if (key == "turnOver") {
								if (target.isTurnedOver()) {
									if (target.hasSkillTag("noturn")) {
										return 0;
									}
									return get.attitude(player, target);
								}
							}
							return -get.attitude(player, target) * target.countCards("h");
						},
					},
				},
				商: {
					red: {
						piano: {
							str: "获得两张临时牌",
							key: 2,
						},
						forte: {
							str: "获得六张临时牌",
							key: 6,
						},
						content: async function (event, trigger, player) {
							let num = event.key,
								cards = [];
							while (num > 0) {
								const card = lib.jlsg.createTempCard(null, null, null, null, true);
								if (card) {
									cards.add(card);
								}
								num--;
							}
							if (cards.length) {
								await event.target.gain(cards, "draw2");
							}
						},
						ai(volume, key, player, target) {
							return get.attitude(player, target) * (20 - target.countCards("h"));
						},
					},
					black: {
						piano: {
							str: "随机获得其一张牌",
							key: 1,
						},
						forte: {
							str: "随机获得其三张牌",
							key: 3,
						},
						content: async function (event, trigger, player) {
							const cards = event.target.getGainableCards(player, "he");
							if (cards.length) {
								await player.gain(event.target, cards.randomGets(event.key), "giveAuto");
							}
						},
						ai(volume, key, player, target) {
							return get.effect(target, { name: "shunshou_copy2" }, player, player);
						},
					},
				},
				角: {
					red: {
						piano: {
							str: "回复1点体力",
						},
						forte: {
							str: "回复1点体力，获得一个与回复有关的技能",
							key(player) {
								let skill = get.info("jlsg_qixian").getSkills("recover", player);
								return skill;
							},
							prompt(key) {
								return `回复1点体力，获得${get.poptip(key)}`;
							},
						},
						content: async function (event, trigger, player) {
							await event.target.recover(1);
							if (typeof event.key == "string" && event.key in lib.skill) {
								await event.target.addSkills(event.key);
							}
						},
						ai(volume, key, player, target) {
							return get.recoverEffect(target, player, player);
						},
					},
					black: {
						piano: {
							str: "失去1点体力",
							key: 1,
						},
						forte: {
							str: "失去3点体力",
							key: 3,
						},
						content: async function (event, trigger, player) {
							await event.target.loseHp(event.key);
						},
						ai(volume, key, player, target) {
							return get.effect(target, { name: "losehp" }, player, player);
						},
					},
				},
				徵: {
					red: {
						piano: {
							str: "获得两张随机属性的临时【杀】",
						},
						forte: {
							str: "获得两张随机属性的临时【杀】，令手牌里所有【杀】无次数且不计入次数限制",
							key: "ignoreSha",
						},
						content: async function (event, trigger, player) {
							let num = 2,
								cards = [];
							while (num > 0) {
								num--;
								let card = lib.jlsg.createTempCard("sha", null, undefined, null, true);
								if (card) {
									cards.add(card);
								}
							}
							if (cards.length) {
								await event.target.gain(cards, "draw2");
							}
							if (event.key == "ignoreSha") {
								let sha = event.target.getCards("h", { name: "sha" });
								if (sha.length) {
									event.target.addSkill("jlsg_qixian_buff");
									event.target.addGaintag(sha, "jlsg_qixian");
								}
							}
						},
						ai(volume, key, player, target) {
							return target.getUseValue({ name: "sha" }) * get.sgnAttitude(player, target);
						},
					},
					black: {
						piano: {
							str: "随机造成1点火焰或雷电伤害",
							key() {
								let nature = ["fire", "thunder"].randomGet();
								return { num: 1, nature };
							},
							prompt(key) {
								return `随机造成1点${get.translation(key.nature)}属性伤害`;
							},
						},
						forte: {
							str: "随机造成3点火焰或雷电伤害",
							key() {
								let nature = ["fire", "thunder"].randomGet();
								return { num: 3, nature };
							},
							prompt(key) {
								return `随机造成3点${get.translation(key.nature)}属性伤害`;
							},
						},
						content: async function (event, trigger, player) {
							const { num, nature } = event.key;
							await event.target.damage(num, nature);
						},
						ai(volume, key, player, target) {
							return get.damageEffect(target, player, player, key.nature);
						},
					},
				},
				羽: {
					red: {
						piano: {
							str: "随机触发其他正弦弱音效果，触发两次",
							key: { direction: "red", volume: "piano" },
						},
						forte: {
							str: "随机触发其他正弦强音效果，触发两次",
							key: { direction: "red", volume: "forte" },
						},
						ai(volume, key, player, target) {
							return get.attitude(player, target);
						},
					},
					black: {
						piano: {
							str: "随机触发其他逆弦弱音效果，触发两次",
							key: { direction: "black", volume: "piano" },
						},
						forte: {
							str: "随机触发其他逆弦强音效果，触发两次",
							key: { direction: "black", volume: "forte" },
						},
						ai(volume, key, player, target) {
							return -get.attitude(player, target);
						},
					},
				},
				文: {
					red: {
						piano: {
							str: "获得两张不能造成伤害的临时基本牌或锦囊牌",
						},
						forte: {
							str: "获得两张不能造成伤害的临时基本牌或锦囊牌，获得一个与伤害无关的技能",
							key(player) {
								let skill = get.info("jlsg_qixian").getSkills("nodamage", player);
								return skill;
							},
							prompt(key) {
								return `获得两张不能造成伤害的临时基本牌或锦囊牌，获得${get.poptip(key)}`;
							},
						},
						content: async function (event, trigger, player) {
							const cards = [];
							while (cards.length < 2) {
								let name = lib.inpile.filter(name => get.type2(name, false) != "equip" && !get.tag({ name }, "damage")).randomGet();
								let card = lib.jlsg.createTempCard(name, null, null, null, true);
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await event.target.gain(cards, "draw2");
							}
							if (typeof event.key == "string" && event.key in lib.skill) {
								await event.target.addSkills(event.key);
							}
						},
						ai(volume, key, player, target) {
							return get.attitude(player, target);
						},
					},
					black: {
						piano: {
							str: "随机弃置两张不能造成伤害的基本牌或锦囊牌",
							key: 2,
						},
						forte: {
							str: "弃置所有不能造成伤害的基本牌或锦囊牌",
							key: "all",
						},
						content: async function (event, trigger, player) {
							const cards = event.target.getDiscardableCards(event.target, "he", card => {
								if (!["basic", "trick"].includes(get.type2(card))) {
									return false;
								}
								return !get.tag(card, "damage");
							});
							if (!cards.length) {
								return;
							}
							const cards2 = event.key == "all" ? cards : cards.randomGets(2);
							await event.target.discard(cards2);
						},
						ai(volume, key, player, target) {
							return get.effect(target, { name: "guohe_copy2" }, player, player) * target.countDiscardableCards(target, "he");
						},
					},
				},
				武: {
					red: {
						piano: {
							str: "获得两张能造成伤害的临时基本牌或锦囊牌",
						},
						forte: {
							str: "获得两张能造成伤害的临时基本牌或锦囊牌，获得一个与伤害有关的技能",
							key(player) {
								let skill = get.info("jlsg_qixian").getSkills("damage", player);
								return skill;
							},
							prompt(key) {
								return `获得两张能造成伤害的临时基本牌或锦囊牌，获得${get.poptip(key)}`;
							},
						},
						content: async function (event, trigger, player) {
							const cards = [];
							while (cards.length < 2) {
								let name = lib.inpile.filter(name => get.type2(name, false) != "equip" && get.tag({ name }, "damage")).randomGet();
								let card = lib.jlsg.createTempCard(name, null, null, null, true);
								if (card) {
									cards.push(card);
								}
							}
							if (cards.length) {
								await event.target.gain(cards, "draw2");
							}
							if (typeof event.key == "string" && event.key in lib.skill) {
								await event.target.addSkills(event.key);
							}
						},
						ai(volume, key, player, target) {
							return get.attitude(player, target);
						},
					},
					black: {
						piano: {
							str: "随机弃置两张能造成伤害的基本牌或锦囊牌",
							key: 2,
						},
						forte: {
							str: "弃置所有能造成伤害的基本牌或锦囊牌",
							key: "all",
						},
						content: async function (event, trigger, player) {
							const cards = event.target.getDiscardableCards(event.target, "he", card => {
								if (!["basic", "trick"].includes(get.type2(card))) {
									return false;
								}
								return get.tag(card, "damage");
							});
							if (!cards.length) {
								return;
							}
							const cards2 = event.key == "all" ? cards : cards.randomGets(2);
							await event.target.discard(cards2);
						},
						ai(volume, key, player, target) {
							return get.effect(target, { name: "guohe_copy2" }, player, player) * target.countDiscardableCards(target, "he");
						},
					},
				},
			};
			let yu = result["羽"];
			for (let direction in yu) {
				yu[direction].content = async function (event, trigger, player) {
					const { direction, volume } = event.key,
						types = Object.keys(get.info("jlsg_qixian").effects).remove("羽"),
						translate = {
							red: "正弦",
							black: "逆弦",
							piano: "弱音",
							forte: "强音",
						};
					let num = 2;
					while (num > 0) {
						num--;
						const type = types.randomGet(),
							{ content } = get.info("jlsg_qixian").effects[type][direction],
							info = { ...get.info("jlsg_qixian").effects[type][direction][volume] };
						let { str, key, prompt } = info;
						if (typeof key == "function") {
							key = key(player);
						}
						if (!prompt) {
							prompt = str;
						} else if (typeof prompt == "function") {
							prompt = prompt(key, player);
						}
						if (!event.target.isIn() || !player.isIn()) {
							break;
						}
						game.log(player, "对", event.target, "执行", `#y${type}`, "的", `#y${translate[direction]}${translate[volume]}`, "效果：", `#y${get.plainText(prompt)}`);
						/*此该效果不计入弱音发动次数
						if (volume == "piano") {
							player.storage.jlsg_qixian.count++;
							player.markSkill("jlsg_qixian_effect");
						}
						*/
						const next = game.createEvent("jlsg_qixian_effect2", false);
						next.player = player;
						next.target = event.target;
						next.jlsg_qixian_type = type;
						next.jlsg_qixian_direction = direction;
						next.jlsg_qixian_volume = volume;
						next.key = key;
						next.setContent(content);
						await next;
					}
				};
			}
			result["羽"] = yu;
			delete this.effects;
			this.effects = result;
			return result;
		},
		getSkills(key, player) {
			const check = function (key, info, translation) {
				if (key == "maxHandcard") {
					return translation.indexOf("手牌上限") > -1;
				} else if (key == "draw") {
					if (translation.indexOf("额定摸牌数") > -1) {
						return true;
					} else if (translation.indexOf("摸牌阶段") > -1) {
						if (translation.indexOf("放弃摸牌") > -1) {
							return false;
						}
						return true;
					}
					if (info.trigger) {
						for (let role in info.trigger) {
							if (Array.isArray(info.trigger[role])) {
								if (info.trigger[role].some(i => i.indexOf("phaseDraw") > -1)) {
									return true;
								}
							} else if (info.trigger[role].indexOf("phaseDraw") > -1) {
								return true;
							}
						}
					}
				} else if (key == "shaUsable") {
					if (translation.indexOf("杀") == -1) {
						return false;
					} else if (translation.indexOf("的次数上限") > -1) {
						return true;
					} else if (translation.indexOf("的使用次数上限") > -1) {
						return true;
					} else if (translation.indexOf("且次数上限") > -1) {
						return true;
					}
				} else if (key == "maxHp") {
					return translation.indexOf("体力上限") > -1;
				} else if (key == "attack") {
					return translation.indexOf("攻击范围") > -1;
				} else if (key == "recover") {
					if (get.info("jlsg_qixian").getInclusion(translation, "recover")) {
						return true;
					}
					return translation.indexOf("回复") > -1;
				} else if (key == "damage") {
					if (get.info("jlsg_qixian").getInclusion(translation, "damage")) {
						return true;
					}
					return translation.indexOf("伤害") > -1;
				} else if (key == "nodamage") {
					if (get.info("jlsg_qixian").getInclusion(translation, "nodamage")) {
						return true;
					}
					return translation.indexOf("伤害") == -1;
				}
				return false;
			};
			const skill = get
				.gainableSkills((info, skill) => !info.charlotte && !player.hasSkill(skill, null, false, false))
				.randomSort()
				.find(skill => {
					const info = get.info(skill),
						translation = get.skillInfoTranslation(skill, player);
					if (check(key, info, translation)) {
						return true;
					}
					return false;
				});
			return skill;
		},
		getInclusion(str, tag) {
			const names = Object.keys(lib.card);
			for (const name of names) {
				let type = get.type2(name);
				if (!["basic", "trick"].includes(type)) {
					continue;
				}
				if (tag == "damage") {
					if (!get.tag({ name }, "damage")) {
						continue;
					}
				} else if (tag == "nodamage") {
					if (get.tag({ name }, "damage")) {
						continue;
					}
				} else if (tag == "recover") {
					if (!get.tag({ name }, "recover") && !get.tag({ name }, "save")) {
						continue;
					}
				}
				const reg = `【${get.translation(name)}】`;
				if (name == "sha") {
					if (str.includes(reg)) {
						return true;
					}
					for (let nature of lib.inpile_nature) {
						const reg1 = `【${get.translation(nature) + get.translation(name)}】`,
							reg2 = `${get.translation(nature)}【${get.translation(name)}】`;
						if (str.includes(reg1) || str.includes(reg2)) {
							return true;
						}
					}
				} else {
					if (!str.includes(reg)) {
						continue;
					}
					return true;
				}
			}
			return false;
		},
		bestMatch: ["角", "文", "宫", "羽", "商", "徵", "武"],
		group: "jlsg_qixian_start",
		subSkill: {
			backup: {
				audio: "jlsg_qixian",
				prompt: "是否调换选中弦音位置",
				async content(event, trigger, player) {
					const storage = player.getStorage("jlsg_qixian", {
							count: 0,
							list: Array.from({ length: 7 }, (v, i) => Object.keys(get.info("jlsg_qixian").effects)[i]),
						}),
						{ links } = get.info(event.name);
					const [first, second] = links
						.map(i => get.translation(i[2]))
						.sort((a, b) => {
							const list = storage.list;
							return list.indexOf(a) - list.indexOf(b);
						});
					game.log(player, "调换了", `#y${first}`, "和", `#y${second}`, "的位置");
					player.chat("我调换了弦音位置");
					let firstIndex = storage.list.indexOf(first),
						secondIndex = storage.list.indexOf(second);
					storage.list[firstIndex] = second;
					storage.list[secondIndex] = first;
					player.setStorage("jlsg_qixian", storage, true);
				},
			},
			start: {
				audio: "jlsg_qixian",
				trigger: {
					player: "enterGame",
					global: "phaseBefore",
				},
				filter(event, player) {
					return event.name != "phase" || game.phaseNumber == 0;
				},
				forced: true,
				async content(event, trigger, player) {
					let num = player.maxHp - 7;
					if (num > 0) {
						await player.loseMaxHp(num);
					} else if (num < 0) {
						await player.gainMaxHp(-num);
					}
					if (Object.keys(player.getStorage("jlsg_qixian", {})).length) {
						return;
					}
					const list = Array.from({ length: 7 }, (v, i) => Object.keys(get.info("jlsg_qixian").effects)[i]).randomSort();
					player.setStorage("jlsg_qixian", { count: 0, list }, true);
					player.addSkill("jlsg_qixian_effect");
				},
			},
			effect: {
				charlotte: true,
				onremove(player) {
					player.removeStorage("jlsg_qixian");
				},
				mod: {
					aiOrder(player, card, num) {
						if (player.isDying()) {
							return;
						} else if (get.event().name != "chooseToUse") {
							return;
						} else if (get.position(card) != "h") {
							return;
						} else if (typeof card.number != "number" || card.number < 1 || !Number.isFinite(card.number)) {
							return;
						} else if (!["red", "black"].includes(get.color(card, false))) {
							return;
						}
						let hp = player.hp + (get.color(card) == "red" ? card.number : -card.number);
						while (hp < 1) {
							hp += player.maxHp;
						}
						while (hp > player.maxHp) {
							hp -= player.maxHp;
						}
						if (hp < player.hp) {
							hp = -hp;
						}
						return num + hp;
					},
				},
				mark: true,
				marktext: "弦",
				intro: {
					markcount(storage, player) {
						return player.getStorage("jlsg_qixian")?.count;
					},
					mark(dialog, content, player) {
						const storage = player.getStorage("jlsg_qixian");
						const { count, list } = storage;
						dialog.addText(`已发动弱音次数：${count} / 2`);
						let num = player.hp;
						while (num > 7) {
							num -= 7;
						}
						while (num < 1) {
							num += 7;
						}
						let str = list.join("");
						str = `${str.slice(0, num - 1)}<span class="yellowtext">|${str.slice(num - 1, num)}|</span>${str.slice(num)}`;
						dialog.addText(str);
					},
				},
				audio: "jlsg_qixian",
				trigger: {
					player: ["useCardAfter", "changeHp"],
				},
				filter(event, player) {
					if (!player.getStorage("jlsg_qixian", {})?.list?.length) {
						return false;
					} else if (player.isDying()) {
						return false;
					}
					// 体力未实际变化时不应触发弦音效果与音量计数
					if (event.name == "changeHp" && (!event.num || player.hp == event.originalHp)) {
						return false;
					}
					if (event.name == "useCard") {
						if (typeof event.card.number != "number" || event.card.number < 1 || !Number.isFinite(event.card.number)) {
							return false;
						} else if (!["red", "black"].includes(get.color(event.card, false))) {
							return false;
						} else if (
							!player.hasHistory("lose", function (evt) {
								const evtx = evt.relatedEvent || evt.getParent();
								return evt.hs.length > 0 && evtx == event;
							})
						) {
							return false;
						}
					}
					return true;
				},
				async cost(event, trigger, player) {
					const storage = player.getStorage("jlsg_qixian");
					let num = player.hp,
						direction = "red",
						volume = storage.count >= 2 ? "forte" : "piano",
						result;
					if (trigger.name == "useCard") {
						num = player.hp + (get.color(trigger.card) == "red" ? trigger.card.number : -trigger.card.number);
						direction = get.color(trigger.card, false);
					} else {
						if (trigger.jlsg_qixian_direction) {
							direction = trigger.jlsg_qixian_direction;
						} else {
							direction = trigger.num > 0 ? "red" : "black";
						}
					}
					while (num < 1) {
						num += player.maxHp;
					}
					while (num > player.maxHp) {
						num -= player.maxHp;
					}
					if (trigger.name == "useCard" && num == player.hp) {
						return;
					}
					let type = storage.list[num - 1],
						translate = {
							red: "正弦",
							black: "逆弦",
							piano: "弱音",
							forte: "强音",
						};
					const info = {
						...(get.info("jlsg_qixian").effects[type]?.[direction]?.[volume] || {}),
					};
					let { str, key, prompt } = info;
					if (typeof key == "function") {
						key = key(player);
					}
					if (!prompt) {
						prompt = str;
					} else if (typeof prompt == "function") {
						prompt = prompt(key, player);
					}
					let str2 = [type, `${translate[direction]}${translate[volume]}`, trigger.name == "useCard" ? str : prompt].map(i => {
						return `<span class="yellowtext">${i}</span>`;
					});
					str2 = `${str2[0]}的${str2[1]}效果：${str2[2]}`;
					if (trigger.name == "useCard") {
						if (!type) {
							str2 = "无弦音效果";
						} else {
							str2 = `触发${str2}`;
						}
						result = await player
							.chooseBool(`###${get.prompt("jlsg_qixian")}###将你的体力值从${player.hp}变为${num}<br>（${str2}）`)
							.set("ai", (event, player) => {
								const { num, type } = get.event();
								return Boolean(type) && !(num < player.hp && lib.jlsg.ai.aiNeedDefend(player));
							})
							.set("type", type)
							.set("num", num)
							.forResult();
					} else {
						if (!type) {
							return;
						} else {
							str2 = `执行${str2}`;
						}
						result = await player
							.chooseTarget(`###${get.prompt("jlsg_qixian")}###选择一名角色${str2}`)
							.set("ai", target => {
								const { volume, key, extraAi, player } = get.event();
								return extraAi(volume, key, player, target);
							})
							.set("volume", volume)
							.set("key", key)
							.set("extraAi", get.info("jlsg_qixian").effects[type][direction].ai)
							.forResult();
					}
					event.result = {
						bool: result.bool,
						targets: result.targets,
						cost_data: {
							num,
							type,
							direction,
							volume,
							str,
							prompt,
							key,
						},
					};
				},
				async content(event, trigger, player) {
					const { num, type, direction, volume, str, prompt, key } = event.cost_data;
					if (trigger.name == "useCard") {
						game.log(player, `体力值从${player.hp}调整为${num}`);
						await player.changeHp(num - player.hp).set("jlsg_qixian_direction", direction);
					} else {
						const storage = player.getStorage("jlsg_qixian");
						if (storage.count >= 2) {
							storage.count -= 2;
						} else {
							storage.count++;
						}
						player.setStorage("jlsg_qixian", storage, true);
						const { content } = get.info("jlsg_qixian").effects[type][direction],
							translate = {
								red: "正弦",
								black: "逆弦",
								piano: "弱音",
								forte: "强音",
							};
						game.log(player, "对", event.targets[0], "执行", `#y${type}`, "的", `#y${translate[direction]}${translate[volume]}`, "效果：", `#y${type == "羽" ? str : get.plainText(prompt)}`);
						const next = game.createEvent("jlsg_qixian_effect2", false);
						next.player = player;
						next.target = event.targets[0];
						next.jlsg_qixian_type = type;
						next.jlsg_qixian_direction = direction;
						next.jlsg_qixian_volume = volume;
						next.key = key;
						next.setContent(content);
						await next;
					}
				},
			},
			buff: {
				charlotte: true,
				init(player, skill) {
					player.setStorage(skill, { maxHandcard: 0, draw: 0, shaUsable: 0, attack: 0 }, true);
				},
				onremove: true,
				mark: true,
				marktext: "↑",
				intro: {
					name: "七弦",
					nocount: true,
					mark(dialog, storage, player) {
						const translate = {
							maxHandcard: "手牌上限",
							draw: "额定摸牌数",
							shaUsable: "使用【杀】的次数上限",
							attack: "攻击范围",
						};
						for (let i in translate) {
							if (storage[i] > 0) {
								dialog.addText(`${translate[i]}：+${storage[i]}`);
							}
						}
					},
				},
				mod: {
					maxHandcard(player, num) {
						return num + (player.getStorage("jlsg_qixian_buff", {}).maxHandcard || 0);
					},
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							let vcard = get.autoViewAs(card);
							if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_qixian"))) {
								return Infinity;
							}
							return num + (player.getStorage("jlsg_qixian_buff", {}).shaUsable || 0);
						}
					},
					attackRange(player, num) {
						return num + (player.getStorage("jlsg_qixian_buff", {}).attack || 0);
					},
				},
				trigger: {
					player: ["phaseDrawBegin2", "useCard1"],
				},
				filter(event, player) {
					if (event.name == "phaseDraw") {
						return !event.numFixed;
					}
					if (event.addCount === false) {
						return false;
					}
					return player.hasHistory("lose", evt => {
						const evtx = evt.relatedEvent || evt.getParent();
						return evtx == event && Object.values(evt.gaintag_map).flat().includes("jlsg_qixian");
					});
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					if (trigger.name == "phaseDraw") {
						trigger.num += player.getStorage(event.name, {}).draw;
					} else {
						trigger.addCount = false;
						const stat = player.getStat().card,
							name = trigger.card.name;
						if (typeof stat[name] === "number") {
							stat[name]--;
						}
					}
				},
			},
			debuff: {
				charlotte: true,
				init(player, skill) {
					player.setStorage(skill, { filterDamage: 0 }, true);
				},
				onremove: true,
				mark: true,
				marktext: "↓",
				intro: {
					name: "七弦",
					nocount: true,
					mark(dialog, storage, player) {
						const translate = {
							filterDamage: "下次造成伤害",
						};
						for (let i in translate) {
							if (storage[i] > 0) {
								dialog.addText(`${translate[i]}：-${storage[i]}`);
							}
						}
					},
				},
				trigger: {
					source: "damageBegin1",
				},
				filter(event, player) {
					return player.getStorage("jlsg_qixian_debuff", {}).filterDamage > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num -= player.getStorage("jlsg_qixian_debuff", {}).filterDamage;
					player.removeSkill(event.name);
				},
			},
		},
		ai: {
			order(item, player) {
				player = player || get.player();
				const bestMatch = get.info("jlsg_qixian").bestMatch,
					list = player.getStorage("jlsg_qixian", {}).list;
				if (!list?.length) {
					return 0;
				}
				const indexList = list.map((v, i) => {
					return Math.abs(bestMatch.indexOf(v) - i);
				});
				if (indexList.every(i => i == 0)) {
					return 0;
				}
				let max = Math.max(...indexList);
				return max + 5;
			},
			result: {
				player(player) {
					return get.order("jlsg_qixian", player);
				},
			},
		},
	},
	jlsg_taotie: {
		audio: "ext:极略/audio/skill:2",
		updateShaUsableMap() {
			const obj = {};
			for (const i of game.players) {
				let num = get.info("jlsgsy_longbian").countShaUsable(i);
				if (typeof num != "number") {
					num = 1;
				}
				obj[i.playerid] = num;
			}
			_status.playerShaUsableMap = obj;
		},
		hasShaUsableChanged() {
			if (!_status.playerShaUsableMap) {
				get.info("jlsg_taotie").updateShaUsableMap();
			}
			const map = _status.playerShaUsableMap;
			let list = {};
			for (const i of game.players) {
				let num = get.info("jlsgsy_longbian").countShaUsable(i);
				if (typeof num != "number") {
					num = 1;
				}
				if (map[i.playerid] != num) {
					list[i.playerid] = map[i.playerid] - num;
				}
			}
			get.info("jlsg_taotie").updateShaUsableMap();
			return list;
		},
		init2: (player, skill) => get.info(skill).updateShaUsableMap(),
		trigger: {
			global: ["loseAfter", "equipAfter", "loseAsyncAfter", "cardsDiscardAfter", "loseHpAfter", "damageEnd", "loseMaxHpAfter", "changeSkillsAfter"],
		},
		getIndex(event, player) {
			if (["damage", "loseHp", "loseMaxHp", "changeSkills"].includes(event.name)) {
				return [event.player];
			}
			return game.filterPlayer2().sortBySeat();
		},
		filter(event, player, triggername, target) {
			if (player.countSkill("jlsg_taotie") >= player.getHp()) {
				return false;
			}
			if (target == player) {
				return false;
			} else if (event.name == "changeSkills") {
				return event.removeSkill.filter(i => !get.info(i)?.charlotte && lib.translate[i]).length;
			} else if (["damage", "loseHp", "loseMaxHp"].includes(event.name)) {
				return true;
			}
			let cards = [];
			if (event.name != "cardsDiscard") {
				cards = event.getd(target, "cards2");
			} else {
				if (event.cards.filterInD("d").length <= 0) {
					return false;
				}
				const evt = event.getParent();
				if (evt.name != "orderingDiscard") {
					return false;
				}
				const evtx = evt.relatedEvent || evt.getParent();
				target.checkHistory("lose", evtxx => {
					let cards2 = evtxx.getl(target).cards2.filterInD("d");
					if (!cards2.length) {
						return false;
					}
					if (evtx == (evtxx.relatedEvent || evtxx.getParent())) {
						cards.addArray(cards2);
					}
				});
			}
			return cards.filter(card => !card.willBeDestroyed("discardPile", get.owner(card), event)).length;
		},
		forced: true,
		logTarget: (event, player, triggername, target) => target,
		async content(event, trigger, player) {
			if (["damage", "loseHp"].includes(trigger.name)) {
				await player.recover(trigger.num);
			} else if (trigger.name == "loseMaxHp") {
				await player.gainMaxHp(trigger.num);
			} else if (trigger.name == "changeSkills") {
				await player.addSkills(trigger.removeSkill.filter(i => !get.info(i)?.charlotte && lib.translate[i]));
			} else {
				let cards = [];
				if (trigger.name != "cardsDiscard") {
					cards = trigger.getd(event.indexedData, "cards2");
				} else {
					const evt = trigger.getParent();
					const evtx = evt.relatedEvent || evt.getParent();
					event.indexedData.getHistory("lose", evtxx => {
						let cards2 = evtxx.getl(event.indexedData).cards2.filterInD("d");
						if (!cards2.length) {
							return false;
						}
						if (evtx == (evtxx.relatedEvent || evtxx.getParent())) {
							cards.addArray(cards2);
						}
					});
				}
				cards = cards.filter(card => !card.willBeDestroyed("discardPile", get.owner(card), trigger));
				if (cards.length) {
					await player.gain(cards, "gain2");
				}
			}
		},
		group: ["jlsg_taotie_check"],
		subSkill: {
			check: {
				trigger: {
					global: ["jlsg_yaolingAfter", "logSkill", "useSkillAfter", "dieAfter", "changeHp", "equipAfter", "changeSkillsAfter"],
				},
				getIndex(event, player, triggername) {
					if (triggername == "jlsg_yaolingAfter" && event.drawReduce) {
						return [event.drawReduce];
					}
					let list = Object.entries(get.info("jlsg_taotie").hasShaUsableChanged());
					return list;
				},
				filter(event, player, triggername, info) {
					if (player.countSkill("jlsg_taotie") >= player.getHp()) {
						return false;
					}
					return player.playerid != info[0] && info[1] > 0;
				},
				forced: true,
				popup: false,
				logTarget(event, player, triggername, info) {
					let target = (_status.connectMode ? lib.playerOL : game.playerMap)[info[0]];
					return target;
				},
				async content(event, trigger, player) {
					player.logSkill("jlsg_taotie", event.targets);
					let storage = player.getStorage("jlsg_taotie_buff", { sha: 0, draw: 0 });
					if (event.triggername == "jlsg_yaolingAfter" && trigger.drawReduce) {
						storage.draw += trigger.drawReduce[1];
					} else {
						storage.sha += event.indexedData[1];
					}
					player.addSkill("jlsg_taotie_buff");
					player.setStorage("jlsg_taotie_buff", storage, true);
				},
			},
			buff: {
				charlotte: true,
				onremove: true,
				mod: {
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + player.getStorage("jlsg_taotie_buff", { sha: 0 }).sha;
						}
					},
				},
				intro: {
					content(storage, player) {
						storage = storage || { sha: 0, draw: 0 };
						let str = [];
						if (storage.sha > 0) {
							str.add("出杀次数：+" + storage.sha);
						}
						if (storage.draw > 0) {
							str.add("摸牌数：+" + storage.draw);
						}
						return str.join("<br>");
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					return !event.numFixed && player.getStorage("jlsg_taotie_buff", { draw: 0 }).draw > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.getStorage(event.name, { draw: 0 }).draw;
				},
			},
		},
	},
	jlsg_yaoling: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseUseBegin",
		},
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			return event.player.hasCard(card => {
				let sha = get.autoViewAs({ name: "sha", isCard: false }, [card]);
				return player.canUse(sha, event.player, false);
			}, "he");
		},
		async cost(event, trigger, player) {
			const result = await player.choosePlayerCard(trigger.player, "he").forResult();
			event.result = {
				bool: result?.bool,
				targets: [trigger.player],
				cards: result?.links,
			};
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cards,
			} = event;
			const next = player.useCard({ name: "sha", isCard: false }, cards, target);
			await next;
			if (!target.isIn()) {
				return;
			}
			let damaged = player.hasHistory("sourceDamage", evt => evt.getParent(2) == next),
				result;
			if (!damaged) {
				result = await player
					.chooseBool(`耀令：是否失去1点体力，视为以此法对${get.translation(target)}造成了伤害？`)
					.set("ai", (event, player) => {
						const target = get.event().target;
						if (lib.jlsg.ai.aiAttitude(player, target) >= 0) {
							return false;
						}
						return player.hp > 2 && !lib.jlsg.ai.aiNeedDefend(player);
					})
					.set("target", target)
					.forResult();
				if (result?.bool) {
					await player.loseHp(1);
				} else {
					return;
				}
			}
			let list = ["失去1点属性", "失去一个技能"];
			if (!target.getSkills(null, false, false).length) {
				list = list.slice(0, -1);
			}
			if (list.length == 1) {
				result = { control: list[0] };
			} else {
				result = await target
					.chooseControl(list)
					.set("prompt", "耀令：请选择一项")
					.set("ai", (event, player) => {
						const controls = get.event().controls;
						if (controls.includes("失去一个技能")) {
							if (player.getSkills(null, false, false).some(skill => get.info(skill)?.ai?.neg)) {
								return 1;
							}
							return 0;
						}
					})
					.forResult();
			}
			if (result?.control) {
				if (result.control == "失去1点属性") {
					list = ["体力", "体力上限", "出杀次数", "摸牌数"];
					if (!_status.playerShaUsableMap) {
						get.info("jlsg_taotie").updateShaUsableMap();
					}
					if (_status.playerShaUsableMap[target.playerid] <= 0) {
						list.remove("出杀次数");
					}
					result = await target
						.chooseControl(list)
						.set("prompt", "耀令：请选择失去1点属性")
						.set("ai", (event, player) => {
							const controls = get.event().controls;
							if (controls.includes("出杀次数")) {
								if (_status.playerShaUsableMap[player.playerid] > 1) {
									return 2;
								}
							}
							if (player.getDamagedHp() > 3 && player.hp > 0) {
								return 1;
							}
							return 0;
						})
						.forResult();
					if (result?.control) {
						game.log(target, "选择失去1点", "#y" + result.control);
						if (result.control == "体力") {
							await target.loseHp(1);
						} else if (result.control == "体力上限") {
							await target.loseMaxHp(1);
						} else {
							let storage = target.getStorage("jlsg_yaoling_debuff", {
								sha: 0,
								draw: 0,
							});
							if (result.control == "出杀次数") {
								storage.sha++;
							} else {
								event.drawReduce = [target.playerid, 1];
								storage.draw++;
							}
							target.addSkill("jlsg_yaoling_debuff");
							target.setStorage("jlsg_yaoling_debuff", storage, true);
						}
					}
				} else {
					const buttons = target
						.getSkills(null, false, false)
						.filter(skill => !lib.filter.skillDisabled(skill))
						.map(i => [i, '<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【' + get.translation(i) + "】</div><div>" + lib.translate[i + "_info"] + "</div></div>"]);
					result = await target
						.chooseButton(true, ["耀令：请选择失去一个技能", [buttons, "textbutton"]])
						.set("ai", ({ link }) => {
							const info = get.info(link);
							if (info?.ai?.neg) {
								return 114514;
							}
							return 100 - get.skillRank(link);
						})
						.forResult();
					if (result?.bool && result.links?.length) {
						await target.removeSkills(result.links);
					}
				}
			}
		},
		subSkill: {
			debuff: {
				charlotte: true,
				onremove: true,
				mod: {
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num - player.getStorage("jlsg_yaoling_debuff", { sha: 0 }).sha;
						}
					},
				},
				intro: {
					content(storage, player) {
						storage = storage || { sha: 0, draw: 0 };
						let str = [];
						if (storage.sha > 0) {
							str.add("出杀次数：-" + storage.sha);
						}
						if (storage.draw > 0) {
							str.add("摸牌数：-" + storage.draw);
						}
						return str.join("<br>");
					},
				},
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					return !event.numFixed && player.getStorage("jlsg_yaoling_debuff", { draw: 0 }).draw > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num -= player.getStorage("jlsg_yaoling_debuff", { draw: 0 }).draw;
				},
			},
		},
	},
	jlsg_qugu: {
		unique: true,
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "useCard",
		},
		locked: false,
		mod: {
			ignoredHandcard(card, player) {
				if (card.hasGaintag("eternal_jlsg_qugu")) {
					return true;
				}
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && card.hasGaintag("eternal_jlsg_qugu")) {
					return false;
				}
			},
			cardUsable(card, player, num) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards?.some(cardx => cardx.hasGaintag("eternal_jlsg_qugu"))) {
					return Infinity;
				}
			},
		},
		usable(skill, player) {
			return player.maxHp;
		},
		init(player, skill) {
			game.players.forEach(curr => {
				if (!curr._hookTrigger) {
					curr._hookTrigger = [];
				}
				curr._hookTrigger.add("jlsg_qugu_realDamage");
			});
		},
		filter(event, player) {
			let type = get.type(event.card, null, false);
			if (!["basic", "trick"].includes(type)) {
				return false;
			}
			let name = get.name(event.card, false),
				info = lib.card[name];
			if (!info || info.notarget || !info.enable) {
				return false;
			}
			let suit = get.suit(event.card, false),
				lastCard = game.getAllGlobalHistory("useCard", evt => evt != event, event).at(-1)?.card;
			if (!lastCard) {
				return false;
			}
			let suit2 = get.suit(lastCard, false);
			if (!lib.suit.includes(suit2) || suit == suit2) {
				return false;
			}
			return !event.player.isDying();
		},
		checkPlayer(card, player, target) {
			let info = get.info(card);
			if (!info) {
				return;
			}
			if (info.modTarget) {
				if (typeof info.modTarget == "boolean") {
					return info.modTarget;
				} else if (typeof info.modTarget == "function") {
					let bool = Boolean(info.modTarget(card, player, target));
					return bool;
				}
			}
			if (info.selectTarget) {
				return true;
			}
			return false;
		},
		async cost(event, trigger, player) {
			let first,
				type = get.type(trigger.card, null, false),
				card = game.getAllGlobalHistory("useCard", evt => evt != trigger, trigger).at(-1)?.card;
			let suit = get.suit(card, false);
			let cards = (lib.cardPile.standard || [])
				.concat(lib.cardPile.extra || [])
				.filter(info => {
					const cardInfo = lib.card[info[2]];
					if (!cardInfo || cardInfo.notarget || !cardInfo.enable) {
						return false;
					}
					if (!trigger.targets.length || !trigger.targets.every(target => lib.filter.targetEnabled3({ name: info[2] }, trigger.player, target) || (target == trigger.player && get.info("jlsg_qugu").checkPlayer({ name: info[2] }, trigger.player, target)))) {
						return false;
					}
					if (!card) {
						first = true;
					} else {
						first = info[0] == suit;
					}
					return get.type(info[2], null, false) == type && first;
				})
				.reduce((list, info) => {
					if (!list.some(infox => infox[2] == info[2] && infox[3] == info[3])) {
						list.push(["", "", info[2], info[3]]);
					}
					return list;
				}, []);
			if (cards.length) {
				let result = await player.chooseButton([`选择一张牌代替${get.translation(trigger.card)}`, [cards, "vcard"]]).forResult();
				event.result = {
					bool: result.bool,
					confirm: result.confirm,
					cost_data: result.links,
				};
			} else {
				player.chat("杯具");
				event.result = {
					bool: false,
				};
			}
		},
		async content(event, trigger, player) {
			let info = event.cost_data[0];
			let cardInfo = {
				name: info[2],
				suit: trigger.card.suit,
				number: trigger.card.number,
				nature: info[3],
				realDamage: true,
				qugu_unequip: player,
			};
			let card = get.autoViewAs(cardInfo, trigger.cards);
			game.log(player, "将", trigger.card, "改为", card);
			trigger.set("card", card);
			game.log(player, "令", card, "不可响应且造成伤害为真实伤害");
			trigger.nowuxie = true;
			trigger.directHit.addArray(game.players);
			if (lib.skill.qinggang2) {
				trigger.targets.forEach(target => {
					if (target.isIn()) {
						target.addTempSkill("qinggang2");
						target.markAuto("qinggang2", [card]);
					}
				});
			}
			let next = player.draw(2);
			next.gaintag.add("eternal_jlsg_qugu");
			await next;
		},
		group: ["jlsg_qugu_realDamage"],
		subSkill: {
			realDamage: {
				hookTrigger: {
					block(event, player, triggername, skill) {
						if (skill == "_lianhuan") {
							if (event.player == player && event.card?.realDamage) {
								delete event.nature;
								return true;
							}
							return false;
						}
						if (event.player != player || skill == "jlsg_qugu") {
							return false;
						}
						let skills = game.expandSkills(
							player.getSkills(null, false, false, true).filter(skill => {
								let info = get.info(skill);
								return info && !info.charlotte;
							})
						);
						if (!skills.includes(skill)) {
							return false;
						}
						if (["dying", "die", "dieBegin", "dyingBegin"].includes(triggername)) {
							return event.reason?.card?.realDamage;
						} else if (event.name == "damage") {
							return event.card?.realDamage;
						} else if (event.name == "chooseToUse" && event.type == "dying") {
							const dying = event.getParent("dying");
							return dying?.player == player && dying?.reason?.card?.realDamage;
						}
					},
				},
			},
		},
		ai: {
			unequip: true,
			unequip_ai: true,
			skillTagFilter(player, tag, arg) {
				if (!arg?.card?.qugu_unequip) {
					return false;
				}
			},
		},
	},
	jlsg_suhui: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["phaseBegin"],
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2("jlsg_suhui"))
				.set("ai", target => {
					const player = get.player();
					return lib.jlsg.ai.aiAttitude(player, target) + (target === player ? 3 : 0);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			trigger.set("jlsg_suhui", true);
			let target = event.targets[0];
			let hand = target.getCards("h"),
				equip = target.getCards("e"),
				judge = target.getCards("j"),
				maxHp = target.maxHp,
				hp = target.hp,
				tags = {},
				suiffixs = ["used", "round", "block", "blocker", "sunben"],
				usedSkill = [],
				skillList = [];
			hand.forEach(card => {
				if (card.gaintag) {
					for (let tag of card.gaintag) {
						if (!tags[tag]) {
							tags[tag] = [];
						}
						tags[tag].push(card);
					}
				}
			});
			//我啊米诺斯
			target.getSkills(null, false, false, true).forEach(skill => {
				let info = get.info(skill);
				if (info && !info.charlotte && get.skillInfoTranslation(skill, target).length) {
					skillList.push(skill);
				}
				let skills = game.expandSkills([skill]);
				for (let sk of skills) {
					let skInfo = get.info(sk);
					if (skInfo.round && target.storage[sk + "_roundcount"]) {
						usedSkill.push(skill);
					}
					if (target.storage["temp_ban_" + sk]) {
						usedSkill.push(skill);
					}
					if (target.awakenedSkills.includes(sk)) {
						usedSkill.push(skill);
					}
					for (let suffix of suiffixs) {
						if (target.hasSkill(sk + "_" + suffix)) {
							usedSkill.push(skill);
						}
					}
				}
			});
			player.setStorage(
				"jlsg_suhui",
				{
					target: target,
					hand: hand,
					equip: equip,
					judge: judge,
					maxHp: maxHp,
					hp: hp,
					skill: skillList,
					usedSkill: usedSkill,
					tags: tags,
				},
				true
			);
			player.addSkill("jlsg_suhui_huisu");
		},
		subSkill: {
			huisu: {
				trigger: {
					global: ["phaseEnd"],
				},
				filter(event, player) {
					return event.jlsg_suhui && player.storage.jlsg_suhui.target;
				},
				forced: true,
				charlotte: true,
				mark: true,
				marktext: "溯",
				intro: {
					mark(dialog, storage, player) {
						let info = player.getStorage("jlsg_suhui");
						dialog.addText(`记录角色:${get.translation(info.target)}` + "<br/>");
						dialog.addText(`装备区:${get.translation(info.equip).replace(/、/g, ",")}` + "<br/>");
						dialog.addText(`判定区:${get.translation(info.judge).replace(/、/g, ",")}` + "<br/>");
						dialog.addText(`手牌区:${get.translation(info.hand).replace(/、/g, ",")}` + "<br/>");
						dialog.addText(`体力:${info.hp}` + "<br/>");
						dialog.addText(`体力上限:${info.maxHp}` + "<br/>");
						dialog.addText(`技能:${get.translation(info.skill).replace(/、/g, ",")}` + "<br/>");
					},
				},
				onremove: ["jlsg_suhui"],
				async content(event, trigger, player) {
					let target = player.storage.jlsg_suhui?.target;
					if (target?.isAlive()) {
						let result = await player.chooseBool(get.prompt2("jlsg_suhui")).forResult();
						if (result.bool) {
							const cardMap = new Map();
							let cards = target.getCards("hej");
							let next = target.lose(cards, ui.cardPile, "insert");
							next.set("log", false);
							next.set("_triggered", null);
							next.set("insert_index", () => ui.cardPile.firstChild);
							next.set("getlx", true);
							await next;
							for (let key in player.storage.jlsg_suhui) {
								if (["target", "usedSkill", "tags"].includes(key)) {
									continue;
								}
								let info = player.storage.jlsg_suhui[key];
								if (key == "skill") {
									let loseSkill = game.expandSkills(
										target.getSkills(null, false, false, true).filter(skill => {
											let info = get.info(skill);
											return info && !info.charlotte && get.skillInfoTranslation(skill, target).length;
										})
									);
									let gainSkill = game.expandSkills(info);
									let usedSkill = player.storage.jlsg_suhui.usedSkill;
									let refreshSkill = gainSkill.filter(skill => !usedSkill.includes(skill) && !usedSkill.includes(get.sourceSkillFor(skill)));
									target.refreshSkill(refreshSkill);
									target.removeSkill(loseSkill);
									target.addSkill(gainSkill);
								} else if (key == "judge") {
									if (target.isDisabledJudge()) {
										continue;
									}
									for (let card of info) {
										let owner = get.owner(card);
										if (owner) {
											let next = owner.lose(card);
											next.set("_triggered", null);
											await next;
											owner.$throw(card);
										}
										let cards = card[card.cardSymbol]?.cards || [card];
										let cardx = get.autoViewAs(card, cards);
										target.addVirtualJudge(cardx, cards);
									}
								} else if (key == "equip") {
									for (let card of info) {
										if (!target.canEquip(card)) {
											continue;
										}
										let owner = get.owner(card);
										if (owner) {
											let next = owner.lose(card);
											next.set("_triggered", null);
											await next;
											owner.$throw(card);
										}
										let cards = card[card.cardSymbol]?.cards || [card];
										let cardx = get.autoViewAs(card, cards);
										target.directequip([cardx]);
									}
								} else if (key == "hand") {
									let cards = [];
									for (let card of info) {
										if (get.position(card)) {
											let owner = get.owner(card);
											if (owner) {
												let next = owner.lose(card);
												next.set("_triggered", null);
												await next;
												owner.$throw(card);
											}
											cards.push(card);
										} else {
											let cardx = lib.jlsg.createTempCard(card.name, card.suit, card.nature || null, card.number);
											if (cardx) {
												cardMap.set(card, cardx);
												cards.push(cardx);
											}
										}
									}
									target.directgain(cards);
								} else {
									target[key] = info;
								}
							}
							for (let tag in player.storage.jlsg_suhui.tags) {
								let cards = player.storage.jlsg_suhui.tags[tag].map(card => cardMap.get(card) || card);
								target.addGaintag(cards, tag);
							}
							target.update();
						}
					}
					player.removeSkill("jlsg_suhui_huisu");
					player.setStorage("jlsg_suhui", {}, true);
				},
			},
		},
	},
	jlsg_yanfeng: {
		audio: "ext:极略/audio/skill:2",
		enable: "chooseToUse",
		filter(event, player) {
			return event.filterCard(get.autoViewAs({ name: "sha", nature: "fire" }, "unsure"), player, event);
		},
		position: "hes",
		filterCard: true,
		check(card) {
			let val = lib.jlsg.ai.aiSpendCardScore(card, get.player()) - 4;
			if (get.color(card) == "red") {
				val++;
			}
			if (get.name(card) == "sha") {
				val++;
			}
			return val;
		},
		viewAs: {
			name: "sha",
			nature: "fire",
		},
		group: ["jlsg_yanfeng_toTarget", "jlsg_yanfeng_nodamage", "jlsg_yanfeng_draw"],
		subSkill: {
			toTarget: {
				audio: "jlsg_yanfeng",
				trigger: {
					player: "useCardToTargeted",
				},
				filter(event, player) {
					if (!event.isFirstTarget || event.card.name != "sha" || !event.card.hasNature("fire")) {
						return false;
					}
					return get.color(event.card) == "red" || event.cards.every(card => card.name == "sha");
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					if (get.color(trigger.card) == "red") {
						trigger.getParent().baseDamage++;
						if (trigger.getParent().addCount !== false) {
							trigger.getParent().addCount = true;
							const stat = player.getStat().card;
							if (typeof stat["sha"] === "number") {
								stat["sha"]--;
							}
						}
					}
					if (trigger.cards.every(card => card.name == "sha")) {
						trigger.card.storage ??= {};
						trigger.card.storage.jlsg_yanfeng = true;
						trigger.getParent().directHit = game.filterPlayer2();
					}
				},
				ai: {
					unequip: true,
					unequip_ai: true,
					skillTagFilter(player, tag, arg) {
						return arg?.card?.storage?.jlsg_yanfeng;
					},
				},
			},
			nodamage: {
				audio: "jlsg_yanfeng",
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					return (
						event.card.name == "sha" &&
						event.card.hasNature("fire") &&
						!game.hasPlayer2(current => {
							return current.hasHistory("damage", evt => evt.card == event.card);
						})
					);
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					await player.damage(player, "fire");
				},
			},
			draw: {
				audio: "jlsg_yanfeng",
				trigger: {
					player: "damageEnd",
				},
				getIndex(event, player) {
					return event.num;
				},
				filter(event, player) {
					return game.hasNature(event, "fire");
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					await player.draw(2);
				},
				ai: {
					effect: {
						target(card) {
							if (get.tag(card, "fireDamage")) {
								return [1, 2];
							}
						},
					},
				},
			},
		},
		ai: {
			respondSha: true,
			fireAttack: true,
			skillTagFilter(player, tag) {
				if (!player.countCards("hes") || tag != "use") {
					return false;
				}
			},
			order(item, player) {
				if (item != "jlsg_yanfeng") {
					return 0;
				}
				return get.order({ name: "sha", nature: "fire" }, player) + 0.1;
			},
			result: {
				player(player) {
					return lib.jlsg.ai.aiNeedDefend(player) ? -0.5 : 0.2;
				},
			},
		},
	},
	jlsg_shenji: {
		audio: "ext:极略/audio/skill:2",
		mark: true,
		intro: {
			content(storage, player) {
				if (storage === true) {
					return "可发动";
				}
				return "不可发动";
			},
		},
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.getStorage("jlsg_shenji", false) && player.maxHp > 1;
		},
		selectTarget() {
			return [1, get.player().maxHp - 1];
		},
		filterTarget(_, player, target) {
			return true;
		},
		async contentBefore(event, trigger, player) {
			await player.loseMaxHp(event.targets.length);
		},
		async content(event, trigger, player) {
			await event.target.damage(event.target.maxHp, "fire");
		},
		async contentAfter(event, trigger, player) {
			player.setStorage("jlsg_shenji", false, true);
		},
		group: "jlsg_shenji_damage",
		subSkill: {
			damage: {
				charlotte: true,
				audio: false,
				trigger: {
					player: "damageEnd",
				},
				filter(event, player) {
					return game.hasNature(event, "fire");
				},
				firstDo: true,
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					player.setStorage("jlsg_shenji", true, true);
				},
			},
		},
		ai: {
			order: 1,
			halfneg: true,
			fireAttack: true,
			result: {
				player(player) {
					if (!game.hasPlayer(current => get.damageEffect(current, player, player, "fire") > 1)) {
						return 0;
					}
					return 0.5;
				},
				target: -1,
			},
		},
	},
	jlsg_dieyun: {
		unique: true,
		audio: "ext:极略/audio/skill:2",
		mark: true,
		marktext: "韵",
		intro: {
			name: "叠韵",
			content(_, player) {
				const num = player.storage.jlsg_dieyun || 0;
				return `剩余刷新次数：${num}`;
			},
		},
		usable: 3,
		trigger: {
			global: ["gainBefore", "gainMaxHpBefore", "recoverBefore", "addMark", "removeMark", "damageBefore", "loseHpBefore", "loseMaxHpBefore", "loseBegin", "changeSkillsBefore", "changeSkillsAfter", "linkBefore", "turnOverBefore", "disableSkillBefore"],
		},
		init(player) {
			if (!_status.jlsg_dieyun_skill) {
				const characterList = lib.jlsg.characterList,
					list = [];
				for (let name of characterList) {
					const skills = get.character(name, 3);
					list.addArray(skills);
				}
				_status.jlsg_dieyun_skill = list;
			}
			game.players.forEach(current => {
				current.addSkill("jlsg_dieyun_buff");
			});
			game.players.forEach(p => p.setStorage("jlsg_dieyun_note", [p.getHandcardLimit(), p.getCardUsable("sha", true)], true));
		},
		randomBuffList: [
			{
				str: "摸1张牌",
				key: "gain",
				async eff(event, trigger, player) {
					await player.draw();
				},
				ai(player) {
					return get.effect(player, { name: "draw" }, player, player);
				},
			},
			{
				str: "恢复1点体力",
				key: "recover",
				async eff(event, trigger, player) {
					await player.recover();
				},
				ai(player) {
					return get.recoverEffect(player, player, player);
				},
			},
			{
				str: "加1点体力上限",
				key: "gainMaxHp",
				async eff(event, trigger, player) {
					await player.gainMaxHp();
				},
				ai(player) {
					return 3;
				},
			},
			{
				str(player) {
					const list = _status.jlsg_dieyun_skill.filter(skill => {
						return !player.hasSkill(skill, null, false, true);
					});
					if (!list.length) {
						_status.jlsg_dieyun_skillx = null;
						return "获得一个技能";
					}
					_status.jlsg_dieyun_skillx = list.randomGet();
					return `获得一个技能:${get.poptip(_status.jlsg_dieyun_skillx)}`;
				},
				key: "addSkill",
				async eff(event, trigger, player) {
					if (_status.jlsg_dieyun_skillx) {
						await player.addSkills(_status.jlsg_dieyun_skillx);
					}
				},
				ai(player) {
					if (!_status.jlsg_dieyun_skillx) {
						return 0;
					}
					const info = get.info(_status.jlsg_dieyun_skillx);
					if (info?.ai?.combo || info?.ai?.neg) {
						return false;
					}
				},
			},
			{
				str: "手牌上限+1",
				key: "handLimitAdd",
				async eff(event, trigger, player) {
					if (!player.hasSkill("jlsg_dieyun_buff", null, false, false)) {
						player.addSkill("jlsg_dieyun_buff");
					}
					let num = player.storage.jlsg_dieyun_sxnum ?? 0;
					player.setStorage("jlsg_dieyun_sxnum", ++num, true);
				},
				ai: () => 1,
			},
			{
				str: "出杀次数+1",
				key: "useShaAdd",
				async eff(event, trigger, player) {
					if (!player.hasSkill("jlsg_dieyun_buff", null, false, false)) {
						player.addSkill("jlsg_dieyun_buff");
					}
					let num = player.storage.jlsg_dieyun_shanum ?? 0;
					player.setStorage("jlsg_dieyun_shanum", ++num, true);
				},
				ai: () => 1,
			},
			{
				str: "重置",
				key: "relink",
				async eff(event, trigger, player) {
					if (player.isLinked()) {
						await player.link();
					}
				},
				ai(player) {
					return player.isLinked() ? 1 : 0;
				},
			},
			{
				str: "翻至正面",
				key: "returnover",
				async eff(event, trigger, player) {
					if (player.isTurnedOver()) {
						await player.turnOver();
					}
				},
				ai(player) {
					if (player.isTurnedOver()) {
						return 7;
					}
					return 0;
				},
			},
			{
				str: "随机弃置一张牌",
				key: "discard",
				async eff(event, trigger, player) {
					const card = player.getCards("he").randomGet();
					if (card) {
						await player.discard(card);
					}
				},
				ai(player) {
					return player.countCards("he") ? -1 : 0;
				},
			},
			{
				str: "受到一点伤害",
				key: "damage",
				async eff(event, trigger, player) {
					await player.damage();
				},
				ai(player) {
					return get.damageEffect(player, player, player);
				},
			},
			{
				str: "失去1点体力上限",
				key: "loseMaxHp",
				async eff(event, trigger, player) {
					await player.loseMaxHp();
				},
				ai: () => -4,
			},
			{
				str: "失去1点体力",
				key: "loseHp",
				async eff(event, trigger, player) {
					await player.loseHp();
				},
				ai(player) {
					return get.effect(player, { name: "losehp" }, player, player);
				},
			},
			{
				str: "横置",
				key: "link",
				async eff(event, trigger, player) {
					if (!player.isLinked()) {
						await player.link();
					}
				},
				ai(player) {
					return player.isLinked() ? 0 : -1;
				},
			},
			{
				str: "翻面",
				key: "turnover",
				async eff(event, trigger, player) {
					if (!player.isTurnedOver()) {
						await player.turnOver();
					}
				},
				ai(player) {
					return player.isTurnedOver() ? 0 : -7;
				},
			},
			{
				str: "手牌上限-1",
				key: "handLimitSub",
				async eff(event, trigger, player) {
					if (!player.hasSkill("jlsg_dieyun_buff", null, false, false)) {
						player.addSkill("jlsg_dieyun_buff");
					}
					let num = player.storage.jlsg_dieyun_sxnum ?? 0;
					player.setStorage("jlsg_dieyun_sxnum", --num, true);
				},
				ai: () => -1,
			},
			{
				str: "出杀次数-1",
				key: "useShaSub",
				async eff(event, trigger, player) {
					if (!player.hasSkill("jlsg_dieyun_buff", null, false, false)) {
						player.addSkill("jlsg_dieyun_buff");
					}
					let num = player.storage.jlsg_dieyun_shanum ?? 0;
					player.setStorage("jlsg_dieyun_shanum", --num, true);
				},
				ai: () => -1,
			},
			{
				str(player) {
					const skills = player.getSkills(null, false, false).filter(skill => {
						const info = get.info(skill);
						return info && !info.charlotte;
					});
					if (skills.length) {
						_status.jlsg_dieyun_skilly = skills.randomGet();
						return `失去技能:${get.poptip(_status.jlsg_dieyun_skilly)}`;
					}
					_status.jlsg_dieyun_skilly = null;
					return "失去技能";
				},
				key: "removeSkill",
				async eff(event, trigger, player) {
					if (_status.jlsg_dieyun_skilly) {
						await player.removeSkills(_status.jlsg_dieyun_skilly);
					}
				},
				ai() {
					return _status.jlsg_dieyun_skilly ? -10 : 0;
				},
			},
		],
		filter(event, player, name, indexedData) {
			return indexedData.bool;
		},
		getIndex(event, player, name) {
			if (event.getParent("jlsg_dieyun").name) return 0;
			const target = event.player;
			const key = lib.jlsg.debuffSkill.translate[event.name];
			const info = lib.jlsg.debuffSkill.getInfo(event, target, key);
			const list = [];
			const isChangeSkillsAfter = name == "changeSkillsAfter";
			if (!isChangeSkillsAfter) {
				if (key && info.bool) {
					info.key = key;
					info.debuff = true;
					list.push(info);
				}
				if (!key || !info.bool) {
					if (event.name == "gain") {
						const num = event.cards.length;
						list.push({
							key: "gain",
							bool: true,
							num: num,
							str: `获得${num}张牌`,
						});
					} else if (event.name == "gainMaxHp") {
						const num = event.num;
						list.push({
							key: "gainMaxHp",
							bool: true,
							num: num,
							str: `获得${num}点体力上限`,
						});
					} else if (event.name == "recover") {
						const num = event.num;
						list.push({
							key: "recover",
							bool: true,
							num: num,
							str: `回复${num}点体力`,
						});
					} else if (event.name == "link" && target.isLinked()) {
						list.push({ key: "link", bool: true, str: "重置" });
					} else if (event.name == "turnOver" && target.isTurnedOver()) {
						list.push({ key: "turnover", bool: true, str: "翻至正面" });
					}
				}
			}
			if (["changeSkills", "addMark", "removeMark"].includes(event.name)) {
				if (!isChangeSkillsAfter && event.addSkill?.length) {
					list.push({
						key: "addSkill",
						bool: true,
						num: event.addSkill.length,
						str: `获得技能:${event.addSkill.map(item => get.poptip(item)).join("、")}`,
					});
				}
				const note2 = [target.getHandcardLimit(), target.getCardUsable("sha", true)];
				const note = target.getStorage("jlsg_dieyun_note") || note2.slice();
				const limit = note2[0] - note[0],
					sha = note2[1] - note[1];
				if (limit > 0) {
					list.push({
						key: "handLimitAdd",
						bool: true,
						num: limit,
						str: `手牌上限+${limit}`,
					});
				} else if (limit < 0) {
					list.push({
						key: "handLimitAdd",
						bool: true,
						num: -limit,
						debuff: true,
						str: `手牌上限-${-limit}`,
					});
				}
				if (sha > 0) {
					list.push({
						key: "useShaAdd",
						bool: true,
						num: sha,
						str: `出杀次数+${sha}`,
					});
				} else if (sha < 0) {
					list.push({
						key: "useShaAdd",
						bool: true,
						num: -sha,
						debuff: true,
						str: `出杀次数-${-sha}`,
					});
				}
				target.setStorage("jlsg_dieyun_note", note2, true);
			}
			return list;
		},
		async cost(event, trigger, player) {
			const target = trigger.player;
			const info = event.indexedData;
			let str = "";
			let randomEff = get.info("jlsg_dieyun").randomBuffList.randomGet();
			const getStr = eff => {
				const value = typeof eff.str == "string" ? eff.str : eff.str(target);
				return value || "";
			};
			const controls = [
				link => {
					if (link == "刷新") {
						if ((player.storage.jlsg_dieyun ?? 0) > 0) {
							randomEff = get
								.info("jlsg_dieyun")
								.randomBuffList.filter(i => i.key != randomEff.key)
								.randomGet();
							str = getStr(randomEff);
							const prompt = `是否将${get.translation(target)}的${info.str}变为${str}`;
							const evt = get.event();
							evt.set("eff", randomEff);
							const caption = evt.dialog?.querySelector(".caption");
							if (caption) {
								caption.innerHTML = prompt;
							}
							let num = player.storage.jlsg_dieyun ?? 0;
							player.setStorage("jlsg_dieyun", Math.max(0, num - 1), true);
						} else {
							player.chat("没有刷新次数了哦");
						}
					}
					return;
				},
			];
			str = getStr(randomEff);
			const next = player
				.chooseBool(`是否将${get.translation(target)}的${info.str}变为${str}`)
				.set("custom", {
					add: {
						confirm(bool) {
							if (typeof bool !== "boolean") {
								return;
							}
							const event = get.event();
							if (event.controls) {
								event.controls.forEach(i => i.close());
							}
							if (ui.confirm) {
								ui.confirm?.close();
							}
						},
					},
				})
				.set("ai", (event, player) => {
					const evt = get.event();
					const debuff = evt.debuff;
					const buff = evt.eff;
					const target = evt.dy_target;
					const att = get.attitude(player, target);
					const raw = buff.ai(target);
					const value = typeof raw == "number" ? raw : 0;
					const key = (debuff.key || "").toLowerCase();
					let magnitude = typeof debuff.num == "number" ? debuff.num : 1;
					if (key == "turnover") {
						magnitude = 7;
					} else if (key == "link") {
						magnitude = 1;
					} else if (key == "removeskill") {
						magnitude = Math.max(1, debuff.num || 1) * 10;
					}
					if (att > 0) {
						return debuff.debuff ? value > -magnitude : value > magnitude;
					} else {
						return debuff.debuff ? value < -magnitude : value < magnitude;
					}
				})
				.set("debuff", info)
				.set("eff", randomEff)
				.set("dy_target", target);
			if (event.isMine()) {
				next.set("controls", [ui.create.control(controls.concat(["刷新", "stayleft"]))]);
			}
			const result = await next.forResult();
			event.result = {
				bool: result?.bool,
				cost_data: {
					info: randomEff,
					str: str,
				},
			};
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			const { info, str } = event.cost_data;
			const data = event.indexedData;
			const buffname = data.key;
			if (buffname == "handLimitAdd" || buffname == "useShaAdd") {
				if (!target.hasSkill("jlsg_dieyun_buff", null, false, false)) {
					target.addSkill("jlsg_dieyun_buff");
				}
				const storageKey = buffname == "handLimitAdd" ? "jlsg_dieyun_sxnum" : "jlsg_dieyun_shanum";
				let num = target.storage[storageKey] ?? 0;
				if (data.debuff) {
					num += data.num;
				} else {
					num -= data.num;
				}
				target.setStorage(storageKey, num, true);
			} else if (buffname == "addSkill") {
				trigger.addSkill = [];
			} else if (buffname == "removeSkill") {
				trigger.removeSkill = [];
			} else {
				trigger.cancel();
			}
			game.log(player, "将", target, "的", data.str, "变为", str);
			await player.draw();
			let num = player.storage.jlsg_dieyun || 0;
			player.setStorage("jlsg_dieyun", ++num, true);
			const next = game.createEvent("jlsg_dieyun_eff", false);
			next.player = target;
			next.setContent(info.eff);
			await next;
			if (target.isAlive()) {
				target.setStorage("jlsg_dieyun_note", [target.getHandcardLimit(), target.getCardUsable("sha", true)], true);
			}
		},
		group: ["jlsg_dieyun_refresh"],
		subSkill: {
			buff: {
				charlotte: true,
				skillBlocker(player, skill) {},
				mod: {
					maxHandcard(player, num) {
						return num + (player.storage.jlsg_dieyun_sxnum ?? 0);
					},
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + (player.storage.jlsg_dieyun_shanum ?? 0);
						}
					},
				},
			},
			refresh: {
				trigger: {
					global: ["roundStart"],
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					let num = player.storage.jlsg_dieyun || 0;
					num += 2;
					player.setStorage("jlsg_dieyun", num, true);
				},
			},
		},
	},
	jlsg_juexian: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "loseMaxHpAfter",
		},
		filter(event, player) {
			return player.maxHp == 1 && event.num > 0;
		},
		async cost(event, trigger, player) {
			const { targets, links, bool } = await player
				.chooseButtonTarget({
					createDialog: [get.prompt2("jlsg_juexian"), [lib.phaseName.map(i => [i, get.translation(i)]), "tdnodes"]],
					filterTarget(card, player, target) {
						if (ui.selected.buttons.length) {
							const button = ui.selected.buttons[0];
							const list = target.getStorage("jlsg_juexian_buff");
							return !list.includes(button.link);
						}
						return false;
					},
					ai1(button) {
						const link = button.link;
						const player = get.player();
						if (link == "phaseUse") {
							return game.filterPlayer(p => !p.getStorage("jlsg_juexian_buff").includes(link) && get.attitude(player, p) < 0).length * 114;
						} else if (link == "phaseDiscard") {
							return game.filterPlayer(p => !p.getStorage("jlsg_juexian_buff").includes(link) && get.attitude(player, p) > 0).length;
						} else if (["phaseJudge", "phaseDraw"].includes(link)) {
							return 2;
						}
						return 1;
					},
					ai2(target) {
						const phase = ui.selected.buttons?.[0]?.link;
						const player = get.player();
						if (["phaseUse", "phaseDraw"].includes(phase)) {
							return -get.attitude(player, target);
						} else if (["phaseDiscard", "phaseJudge"].includes(phase)) {
							return get.attitude(player, target);
						}
						return 1;
					},
					complexSelect: true,
				})
				.forResult();
			event.result = {
				bool: bool,
				targets: targets,
				cost_data: {
					links: links,
				},
			};
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			const phase = event.cost_data?.links?.[0];
			if (!target || !phase) {
				return;
			}
			const list = target.getStorage("jlsg_juexian_buff").slice();
			if (!target.hasSkill("jlsg_juexian_buff", null, false, false)) {
				target.addSkill("jlsg_juexian_buff");
			}
			list.push(phase);
			target.setStorage("jlsg_juexian_buff", list, true);
			game.log(player, "移除了", target, "的", get.translation(phase));
		},
		subSkill: {
			buff: {
				charlotte: true,
				trigger: {
					player: ["phaseBefore"],
				},
				forced: true,
				filter(event, player) {
					return player.storage.jlsg_juexian_buff?.length;
				},
				async content(event, trigger, player) {
					const list = (trigger.phaseList ?? lib.phaseName).slice();
					const skip = player.storage.jlsg_juexian_buff;
					skip.forEach(phase => {
						list.remove(phase);
					});
					trigger.set("phaseList", list);
				},
			},
		},
	},
	jlsg_pinghe: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCardToPlayered",
			target: "useCardToTargeted",
		},
		filter(event, player) {
			if (!event.targets?.length || event.player === event.target) {
				return false;
			} else if (event.name === "useCardToPlayered" && !event.isFirstTarget) {
				return false;
			}
			return event.card.name === "sha" || get.type(event.card, null, false) === "trick";
		},
		async cost(event, trigger, player) {
			let targets = [trigger.player, ...trigger.targets].unique();
			const num = targets.reduce((num, target) => {
				if (typeof num !== "number") {
					num = num.countCards("h");
				}
				const hs = target.countCards("h");
				return num > hs ? hs : num;
			});
			targets = targets.filter(target => target.countCards("h") === num).sortBySeat(_status.currentPhase);
			if (!targets.length) {
				return;
			}
			event.result = await player
				.chooseBool({
					prompt: get.prompt(event.skill),
					prompt2: `你可以令此牌的使用者和目标中手牌最少的角色(${get.translation(targets)})摸三张牌，本回合其他角色获得的这些牌不能使用或打出，且于弃牌阶段不能弃置。`,
					ai(event, player) {
						const { targets } = get.event();
						return targets.reduce((sum, target) => sum + get.effect(target, { name: "draw" }, player, player), 0) > 0;
					},
					targets,
				})
				.forResult();
			if (event.result?.bool) {
				event.result.targets = targets;
			}
		},
		async content(event, trigger, player) {
			for (const target of event.targets) {
				await target.draw({
					num: 3,
					source: player,
					gaintag: [event.name],
				});
				if (target !== player) {
					target.addTempSkill("jlsg_pinghe_debuff");
				}
			}
		},
		subSkill: {
			debuff: {
				charlotte: true,
				onremove(player) {
					player.removeGaintag("jlsg_pinghe");
				},
				mod: {
					cardEnabled(card, player) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_pinghe"))) {
							return false;
						}
					},
					cardSavable(card, player) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_pinghe"))) {
							return false;
						}
					},
					cardRespondable(card, player) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_pinghe"))) {
							return false;
						}
					},
					cardDiscardable(card, player, name) {
						if (name == "phaseDiscard" && card.hasGaintag("jlsg_pinghe")) {
							return false;
						}
					},
				},
			},
		},
		ai: {
			effect: {
				target_use(card, player, target) {
					if (card.name !== "sha" && get.type(card, null, player) != "trick") {
						return;
					} else if (player.countCards("h") > target.countCards("h")) {
						return [1, 3];
					}
				},
			},
		},
	},
	jlsg_fuhai: {
		beginMarkCount: 2,
		chargeSkill: 5,
		init(player, skill) {
			const num = lib.skill[skill].beginMarkCount;
			player.addCharge(num, false);
		},
		onremove(player, skill) {
			player.removeGaintag(skill);
		},
		mod: {
			cardUsable(card) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_fuhai"))) {
					return Infinity;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return player.countCharge() >= 5 && game.hasPlayer(current => current != player && current.hasCards("h"));
		},
		filterTarget(_, player, target) {
			return target != player && target.hasCards("h");
		},
		async content(event, trigger, player) {
			player.removeCharge(5);
			const cardPile = Array.from(ui.cardPile.childNodes);
			const hs = event.target.getCards("h");
			const num = hs.length;
			game.log(event.target, "将", get.cnNumber(num), "张牌洗入牌堆");
			event.target.$throw(num, 500);
			await event.target.lose({
				cards: hs,
				position: ui.cardPile,
				insert_index() {
					return ui.cardPile.childNodes[get.rand(0, ui.cardPile.childElementCount - 1)];
				},
				//洗入不触发失去牌时机
				_triggered: null,
			});
			game.updateRoundNumber();
			const diff = Array.from(ui.cardPile.childNodes).filter(card => !cardPile.includes(card));
			let result = await player.draw({ num, gaintag: [event.name] }).forResult();
			const discardCards = result?.cards?.filter(card => diff.includes(card));
			if (discardCards?.length) {
				result = await player.modedDiscard({ cards: discardCards }).forResult();
				if (result?.bool && result.cards?.length) {
					await event.target.damage({ num: result.cards.length, source: player });
				}
			}
		},
		group: ["jlsg_fuhai_addCharge", "jlsg_fuhai_clear"],
		subSkill: {
			addCharge: {
				audio: "jlsg_fuhai",
				trigger: {
					global: "drawAfter",
				},
				filter(event, player) {
					if (event.player === player) {
						return false;
					}
					return (event.source || event.getParent().player) === player;
				},
				forced: true,
				async content(event, trigger, player) {
					player.addCharge(1);
				},
				ai: {
					effect: {
						player(card, player, target) {
							if (card.name == "draw" && player != target) {
								if (player.hasSkill("jlsg_fuhai") && !player.isTempBanned("jlsg_fuhai")) {
									if (player.isPhaseUsing() && get.attitude(player, target) < 0) {
										return [1, 1, 1, -target.countCards("h") / 2];
									}
									return [1, player.countCharge(true) > 0 ? 1 : 0];
								}
							}
						},
					},
				},
			},
			clear: {
				charlotte: true,
				trigger: {
					player: "phaseAfter",
				},
				filter(event, player) {
					return player.hasCards("h", card => card.hasGaintag("jlsg_fuhai"));
				},
				silent: true,
				async content(event, trigger, player) {
					player.removeGaintag("jlsg_fuhai");
				},
			},
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "attack") + 6;
			},
			result: {
				player: 1,
				target(player, target) {
					return -lib.jlsg.ai.aiTargetScore(player, target, "disrupt") - target.countCards("h") / 10;
				},
			},
		},
	},
	jlsg_cantianjishenmu_skill: {
		equipSkill: true,
		audio: false,
		trigger: {
			target: "useCardToTargeted",
		},
		filter(event, player) {
			if (player.hasSkillTag("unequip2")) {
				return false;
			}
			if (
				event.player.hasSkillTag("unequip", false, {
					name: event.card ? event.card.name : null,
					target: player,
					card: event.card,
				})
			) {
				return false;
			}
			if (event.player === player || event.excluded.includes(player)) {
				return false;
			}
			return event.card.name === "sha" || get.type(event.card) === "trick";
		},
		check(event, player) {
			return get.effect(player, event.card, event.player, player) < 0;
		},
		async content(event, trigger, player) {
			await player.judge({
				skill: event.name,
				judge(card) {
					return get.color(card) === "red" ? 2 : 0;
				},
				judge2: result => result.bool,
				async callback(event, trigger, player) {
					if (event.judgeResult.color === "red") {
						const evt = event.getParent(2).getTrigger();
						evt.getParent().excluded.add(player);
					}
				},
			});
		},
		ai: {
			effect: {
				target(card, player, target, effect) {
					if (target.hasSkillTag("unequip2")) {
						return;
					} else if (
						player.hasSkillTag("unequip", false, {
							name: card ? card.name : null,
							target: target,
							card: card,
						}) ||
						player.hasSkillTag("unequip_ai", false, {
							name: card ? card.name : null,
							target: target,
							card: card,
						})
					) {
						return;
					}
					if (["basic", "trick"].includes(get.type(card)) && get.attitude(target, player) < 0) {
						return 0.5;
					}
				},
			},
		},
	},
	jlsg_chejian: {
		locked: true,
		init2(player, skill) {
			player.addExtraEquip(skill, "jlsg_cantianjishenmu", true);
		},
		onremove(player, skill) {
			player.removeExtraEquip(skill);
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["judge", "judgeEnd"],
		},
		filter(event, player, name) {
			if (name === "judgeEnd") {
				return get.position(event.result.card) === "d";
			}
			return true;
		},
		async cost(event, trigger, player) {
			if (event.triggername === "judge") {
				const result = await player
					.chooseButton({
						createDialog: [
							`###${get.translation(trigger.player)}的判定牌${get.translation(trigger.player.judging[0])}即将生效，是否发动〖${get.translation(event.skill)}〗改判${trigger.skill ? `〖${get.translation(trigger.skill)}〗` : ""}？###失去一点体力，然后将判定牌替换为一张你指定花色点数的临时牌`,
							[Array.from({ length: 13 }, (v, i) => i + 1), "tdnodes"],
							[
								lib.suit.map(suit => {
									return get.translation(suit);
								}),
								"tdnodes",
							],
						],
						selectButton: 2,
						filterButton({ link }, player) {
							if (!ui.selected.buttons.length) {
								return true;
							}
							const type = typeof link;
							return typeof ui.selected.buttons[0].link !== type;
						},
						complexSelect: true,
						ai({ link }) {
							const { resultAI } = get.event();
							if (!resultAI.length) {
								return 0;
							}
							const type = typeof link;
							if (type === "number") {
								return link === resultAI[0];
							}
							return get.translation(resultAI[1]) === link;
						},
						resultAI: (function () {
							if (get.effect(player, { name: "losehp" }, player, player) + get.value(trigger.player.judging[0], player) <= 0) {
								return [];
							}
							const originalResult = getJudgeResult(trigger.player.judging[0], trigger.player, trigger),
								att = get.attitude(player, trigger.player);
							if (Number(originalResult.bool) * att > 0) {
								return [];
							}
							const numbers = Array.from({ length: 13 }, (v, i) => i + 1),
								{ createTempCard } = lib.jlsg;
							let result = [];
							for (const number of numbers) {
								for (const suit of lib.suit) {
									let card = createTempCard(null, suit, undefined, number);
									const judgeResult = getJudgeResult(card, trigger.player, trigger);
									card.fix();
									card.remove();
									if (Number(judgeResult.bool) * att > 0) {
										if (!result.length || result[2] < judgeResult.judge) {
											result = [number, suit, judgeResult.judge];
										}
									}
								}
							}
							return result;
							function getJudgeResult(card, player, event) {
								let result = {
									card,
									name: card.name,
									number: get.number(card),
									suit: get.suit(card),
									color: get.color(card),
								};
								result.judge = event.judge(result);
								if (result.judge > 0) {
									result.bool = true;
								} else if (result.judge < 0) {
									result.bool = false;
								} else {
									result.bool = null;
								}
								game.checkMod(player, result, "judge", player);
								return result;
							}
						})(),
					})
					.forResult();
				if (result?.bool && result.links?.length) {
					if (typeof result.links[0] !== "number") {
						result.links.reverse();
					}
					event.result = {
						bool: true,
						cost_data: result.links,
					};
				}
			} else {
				event.result = { bool: true };
			}
		},
		async content(event, trigger, player) {
			if (event.triggername === "judge") {
				await player.loseHp(1);
				await player.gain({ cards: [trigger.player.judging[0]], animate: "gain2" });
				const [number, suit] = event.cost_data,
					map = {
						"♥︎": "heart",
						"♦︎": "diamond",
						"♠︎": "spade",
						"♣︎": "club",
					};
				const card = lib.jlsg.createTempCard(null, map[suit], undefined, number);
				if (!card) {
					return;
				}
				const next = player.respond([card], event.name, "highlight", "noOrdering");
				await next;
				const { cards } = next;
				if (cards?.length) {
					trigger.player.judging[0] = cards[0];
					trigger.orderingCards.addArray(cards);
					game.log(trigger.player, "的判定牌改为", cards);
					await game.delay(2);
				}
			} else {
				await player.gain({ cards: [trigger.result.card], animate: "gain2" });
			}
		},
		group: "jlsg_cantianjishenmu_skill",
		ai: {
			rejudge: true,
			tag: {
				rejudge: 1,
			},
		},
	},
	jlsg_kuijie: {
		derivation: ["jlsg_kuijie_faq"],
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "roundStart",
		},
		forced: true,
		async content(event, trigger, player) {
			await player.loseMaxHp(1);
			const { suit } = await player
				.judge({
					skill: event.name,
					judge(card) {},
				})
				.forResult();
			if (!lib.suit.includes(suit)) {
				game.log(player, "没有发现任何天命");
				player.chat("天机不可知");
				return;
			}
			const { tianmingList, addTianming } = get.info(event.name);
			const list = tianmingList[suit];
			for (const num in list) {
				const info = { ...list[num] };
				let str = info.str.slice();
				if (num !== "7" && num !== "8") {
					let expire = get.rand(1, 3);
					info.expire = expire;
					str = `持续${get.cnNumber(expire)}轮，` + info.str;
				}
				info.prompt = str;
				list[num] = info;
			}
			const result = await player
				.chooseButtonTarget({
					createDialog: [
						"###窥劫###请选择要承接的天命和角色",
						[
							Object.entries(list)
								.randomGets(3)
								.map(([num, info]) => [num, info.prompt]),
							"textbutton",
						],
					],
					selectButton: 1,
					ai1({ link }) {
						const { list } = get.event(),
							player = get.player(),
							{ ai_check } = list[link];
						return game.players.reduce((sum, current) => {
							let eff = ai_check(player, current);
							return eff > 0 ? sum + eff : sum;
						}, 0);
					},
					selectTarget: [1, Infinity],
					ai2(target) {
						if (!ui.selected.buttons?.length) {
							return 0;
						}
						const { list } = get.event(),
							player = get.player(),
							{ ai_check } = list[ui.selected.buttons[0].link];
						return ai_check(player, target);
					},
				})
				.set("list", list)
				.forResult();
			if (!result?.bool || !result.links?.length || !result.targets?.length) {
				game.log(player, "天命中断了");
				player.chat("天命中断了");
				return;
			}
			const {
				links: [num],
				targets,
			} = result;
			player.line(targets);
			const info = tianmingList[suit][num];
			game.log(player, "选择", result.targets, "承接天命", `#y${get.plainText(info.str)}`);
			for (const target of targets) {
				await addTianming(target, suit, num, info.expire);
			}
		},
		//天命
		tianmingList: {
			heart: {
				//弘泽
				1: {
					str: "目标角色失去区域内红桃牌后回复1点体力",
					ai_check(player, target) {
						return get.recoverEffect(target, player, player) * target.countCards("hej");
					},
					trigger: {
						player: "loseAfter",
						global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
					},
					filter(event, player) {
						const evt = event.getl(player),
							cards = [];
						if (evt) {
							cards.addArray(evt.cards2);
							cards.addArray(evt.js);
						}
						return cards.some(card => get.suit(card) === "heart");
					},
					async content(event, trigger, player) {
						await player.recover(1);
					},
					ai: {
						effect: {
							player(card, player, target) {
								let vcard = get.autoViewAs(card);
								if (vcard.cards.some(cardx => get.suit(cardx) === "heart") && player.isDamaged()) {
									return [1, 2];
								}
							},
							target(card, player, target) {
								if (get.tag(card, "loseCard") && target.isDamaged()) {
									return [1, 0.1];
								}
							},
						},
					},
				},
				2: {
					str: `目标角色的判定阶段进行一次${get.poptip("jlsg_tiance")}判定`,
					ai_check(player, target) {
						let result = get.result("jlsg_tiance"),
							result1 = 1,
							result2 = 0;
						if (result.player) {
							if (typeof result.player === "function") {
								result.player = result.player(target, target);
							}
							result1 *= result.player;
						}
						if (result.target) {
							if (typeof result.target === "function") {
								result.target = result.target(target, target);
							}
							result2 += result.target;
						}
						return (result1 + result2) * get.attitude(player, target);
					},
					trigger: {
						player: "phaseJudgeBegin",
					},
					async content(event, trigger, player) {
						await player.useSkill({ skill: "jlsg_tiance", targets: [player], addCount: false });
					},
				},
				3: {
					str: "目标角色回复体力后加1点体力上限",
					trigger: {
						player: "recoverEnd",
					},
					ai_check(player, target) {
						return get.recoverEffect(target, player, player);
					},
					async content(event, trigger, player) {
						await player.gainMaxHp(1);
					},
					ai: {
						effect: {
							target(card, player, target) {
								if (get.tag(card, "recover") && target.isDamaged()) {
									return [1, 1];
								}
							},
						},
					},
				},
				4: {
					str: "目标角色的回合开始时发现一个的技能",
					ai_check(player, target) {
						return get.attitude(player, target) * 10;
					},
					trigger: {
						player: "phaseBegin",
					},
					async content(event, trigger, player) {
						const allList = lib.jlsg.characterList.slice(0).randomSort(),
							map = {};
						for (const current of game.filterPlayer2(() => true, undefined, true)) {
							allList.removeArray(get.nameList(current));
						}
						for (let name of allList) {
							if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1 || name.startsWith("jlsgsoul_sp_") || name.startsWith("jlsgsy_")) {
								continue;
							}
							const skills = get.character(name).skills.filter(s => !lib.jlsg.skillDisabled(s, player));
							if (!skills.length) {
								continue;
							} else {
								map[name] = skills.randomGet();
							}
							if (Object.values(map).length >= 3) {
								break;
							}
						}
						if (!Object.keys(map).length) {
							return;
						}
						const result = await player
							.chooseButton({
								createDialog: [`###天命###选择要获得的技能`, [Object.entries(map).map(info => info.reverse()), "skill"]],
								ai({ link }) {
									return get.skillRank(link, "outin");
								},
								forced: true,
							})
							.forResult();
						if (result?.bool && result.links?.length) {
							await player.addSkills(result.links);
						}
					},
				},
				5: {
					str: "目标角色的摸牌阶段开始时摸牌数+2，手牌上限+2",
					ai_check(player, target) {
						return get.effect(target, { name: "draw" }, player, player);
					},
					mod: {
						maxHandcard(player, num) {
							return num + 2;
						},
					},
					trigger: {
						player: "phaseDrawBegin2",
					},
					filter(event) {
						return !event.numFixed;
					},
					async content(event, trigger, player) {
						trigger.num += 2;
					},
				},
				6: {
					str: "目标角色的出牌阶段开始时进行两次神选",
					ai_check(player, target) {
						return get.effect(target, { name: "draw" }, player, player);
					},
					trigger: {
						player: "phaseUseBegin",
					},
					async content(event, trigger, player) {
						let num = 2;
						const { createTempCard, typePBTY } = lib.jlsg;
						while (num-- > 0) {
							const result = await player
								.chooseButton({
									createDialog: ["###天命###请选择要获得的临时牌", [get.inpileVCardList(), "vcard"]],
									ai({ link: [type, _, name, nature] }) {
										return get.player().getUseValue(get.autoViewAs({ name, nature, isCard: true }, "unsure")) + 0.01;
									},
									forced: true,
								})
								.forResult();
							if (result?.bool && result.links?.length) {
								const [_, num, name, nature] = result.links[0];
								let list = typePBTY[get.type2(name, false)].slice().randomSort();
								const info = list.find(infox => infox[2] === name && infox[3] === nature);
								if (info) {
									const card = createTempCard(name, info[0], nature, info[1]);
									if (card) {
										game.log(player, "获得了一张牌");
										await player.gain({ cards: [card], animate: "draw" });
									}
								}
							}
						}
					},
				},
				7: {
					str: "目标角色随机获得两项不同的其他弘泽天命",
					ai_check(player, target) {
						return get.attitude(player, target) * 20;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let num = 2;
						while (num-- > 0) {
							let numx = list.randomRemove();
							await addTianming(player, "heart", numx, get.rand(1, 3));
						}
					},
				},
				8: {
					str: "目标角色随机获得一项持续三轮次的弘泽天命",
					ai_check(player, target) {
						return get.attitude(player, target) * 19;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let numx = list.randomRemove();
						await addTianming(player, "heart", numx, 3);
					},
				},
				9: {
					str: "目标角色每轮受到的前两次负面效果改为摸一张牌",
					ai_check(player, target) {
						return get.attitude(player, target) * 9;
					},
					get trigger() {
						return lib.jlsg.debuffSkill.trigger;
					},
					filter(event, player) {
						if (player.getStorage("jlsg_kuijie_tianmingCount", { 19: 0 })["19"] >= 2) {
							return false;
						}
						return lib.jlsg.debuffSkill.filter.apply(this, arguments);
					},
					async content(event, trigger, player) {
						player.addTempSkill("jlsg_kuijie_tianmingCount", "roundEnd");
						let map = player.getStorage("jlsg_kuijie_tianmingCount", {});
						map["19"] ??= 0;
						map["19"]++;
						player.setStorage("jlsg_kuijie_tianmingCount", map, true);
						let key = lib.jlsg.debuffSkill.translate[trigger.name];
						const { str } = lib.jlsg.debuffSkill.getInfo(trigger, player, key);
						if (trigger.name == "changeSkills") {
							trigger.removeSkill = [];
						} else if (trigger.name == "lose") {
							trigger.cards = trigger.cards.filter(card => {
								if (get.owner(card) == player) {
									return false;
								}
								return !["h", "e"].includes(get.position(card));
							});
							if (!trigger.cards.length) {
								trigger.cancel();
							}
						} else {
							trigger.cancel();
						}
						game.log(player, "将", `#y${str}`, "改为摸一张牌");
						await player.draw(1);
					},
					ai: {
						effect: {
							target(card, player, target) {
								if (target.getStorage("jlsg_kuijie_tianmingCount", { 19: 0 })["19"] >= 2) {
									return;
								}
								if (card.name == "tiesuo") {
									return [0, 1, 0, 0];
								} else if (get.tag(card, "loseCard") && player !== target) {
									return [0, 1, 0, 0];
								} else if (get.tag(card, "damage")) {
									return [0, 1, 0, 0];
								} else if (get.tag(card, "loseHp")) {
									return [0, 1, 0, 0];
								}
							},
						},
					},
				},
			},
			diamond: {
				//曜金
				1: {
					str: "目标角色失去区域内方片牌后获得两张临时伤害牌",
					ai_check(player, target) {
						return get.effect(target, { name: "draw" }, player, player) * target.countCards("hej");
					},
					trigger: {
						player: "loseAfter",
						global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
					},
					filter(event, player) {
						const evt = event.getl(player),
							cards = [];
						if (evt) {
							cards.addArray(evt.cards2);
							cards.addArray(evt.js);
						}
						return cards.some(card => get.suit(card) === "diamond");
					},
					async content(event, trigger, player) {
						let num = 2;
						const { createTempCard, typePBTY } = lib.jlsg,
							cards = [];
						while (num-- > 0) {
							let name = lib.inpile.filter(name => get.is.damageCard({ name })).randomGet();
							const card = createTempCard(name, undefined, undefined, undefined, true);
							if (card) {
								cards.push(card);
							}
						}
						if (cards.length) {
							game.log(player, "获得了两张牌");
							await player.gain({ cards, animate: "draw" });
						}
					},
					ai: {
						effect: {
							player(card, player, target) {
								let vcard = get.autoViewAs(card);
								if (vcard.cards.some(cardx => get.suit(cardx) === "diamond")) {
									return [1, 2];
								}
							},
							target(card, player, target) {
								if (get.tag(card, "loseCard")) {
									return [1, 0.1];
								}
							},
						},
					},
				},
				2: {
					str: `目标角色的判定阶段进行一次${get.poptip("luoshen")}判定`,
					ai_check(player, target) {
						let result = get.result("luoshen"),
							result1 = 1,
							result2 = 0;
						if (result.player) {
							if (typeof result.player === "function") {
								result.player = result.player(target, target);
							}
							result1 *= +result.player;
						}
						if (result.target) {
							if (typeof result.target === "function") {
								result.target = result.target(target, target);
							}
							result2 += result.target;
						}
						return (result1 + result2) * get.attitude(player, target);
					},
					trigger: {
						player: "phaseJudgeBegin",
					},
					async content(event, trigger, player) {
						await player.useSkill("luoshen");
					},
				},
				3: {
					str: "目标角色使用【杀】无次数限制、无距离限制、不能被响应且无视防具",
					ai_check(player, target) {
						return target.getUseValue("sha", false, false) * target.countCards("h") * get.sgnAttitude(player, target);
					},
					mod: {
						cardUsable(card, player, num) {
							if (card.name === "sha") {
								return Infinity;
							}
						},
						targetInRange(card, player) {
							if (card.name == "sha") {
								return true;
							}
						},
					},
					trigger: {
						player: "useCard1",
					},
					filter(event, player) {
						return event.card.name === "sha";
					},
					async content(event, trigger, player) {
						if (trigger.addCount !== false) {
							trigger.addCount = false;
							const stat = player.getStat().card,
								name = trigger.card.name;
							if (typeof stat[name] == "number") {
								stat[name]--;
							}
							game.log(trigger.card, "不计入次数");
						}
						trigger.directHit = game.players;
						game.log(trigger.card, "不能被响应");
					},
					ai: {
						unequip: true,
						unequip_ai: true,
						skillTagFilter(player, tag, arg) {
							if (!arg || arg.name !== "sha") {
								return false;
							}
						},
					},
				},
				4: {
					str: "目标角色的自然回合结束后进行一个额外回合",
					ai_check(player, target) {
						return get.attitude(player, target) * 14;
					},
					trigger: {
						player: "phaseAfter",
					},
					filter(event, player) {
						return !event.skill;
					},
					async content(event, trigger, player) {
						player.insertPhase("jlsg_kuijie_tianming");
					},
				},
				5: {
					str: "目标角色造成的伤害翻倍",
					ai_check(player, target) {
						return get.attitude(player, target) * target.countCards("hs");
					},
					trigger: {
						source: "damageBegin1",
					},
					filter(event, player) {
						return event.num > 0;
					},
					async content(event, trigger, player) {
						trigger.num *= 2;
					},
					ai: {
						effect: {
							player(card, player, target) {
								if (get.is.damageCard(card)) {
									return 2;
								}
							},
						},
					},
				},
				6: {
					str: "目标角色的判定阶段改为摸牌阶段，弃牌阶段改为出牌阶段",
					ai_check(player, target) {
						return get.attitude(player, target) * 16;
					},
					trigger: {
						player: ["phaseBegin", "phaseJudgeBefore", "phaseDiscardBefore"],
					},
					filter(event, player) {
						if (event.name === "phase") {
							return event.phaseList.some(name => name.startsWith("phaseJudge") || name.startsWith("phaseDiscard"));
						}
						return true;
					},
					async content(event, trigger, player) {
						if (trigger.name === "phase") {
							const { phaseList } = trigger;
							while (phaseList.some(name => name.startsWith("phaseJudge") || name.startsWith("phaseDiscard"))) {
								let judge = phaseList.findIndex(name => name.startsWith("phaseJudge"));
								if (judge > -1) {
									phaseList.splice(judge, 1, "phaseDraw|jlsg_kuijie_tianming");
								}
								let discard = phaseList.findIndex(name => name.startsWith("phaseDiscard"));
								if (discard > -1) {
									phaseList.splice(discard, 1, "phaseUse|jlsg_kuijie_tianming");
								}
							}
							trigger.phaseList = phaseList;
						} else {
							trigger.cancel();
							let next;
							if (trigger.name === "phaseJudge") {
								next = player.phaseDraw();
							} else {
								next = player.phaseUse();
							}
							next._extraPhaseReason = "jlsg_kuijie_tianming";
						}
					},
				},
				7: {
					str: "目标角色随机获得两项不同的其他曜金天命",
					ai_check(player, target) {
						return get.attitude(player, target) * 20;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let num = 2;
						while (num-- > 0) {
							let numx = list.randomRemove();
							await addTianming(player, "diamond", numx, get.rand(1, 3));
						}
					},
				},
				8: {
					str: "目标角色随机获得一项持续三轮次的曜金天命",
					ai_check(player, target) {
						return get.attitude(player, target) * 19;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let numx = list.randomRemove();
						await addTianming(player, "diamond", numx, 3);
					},
				},
				9: {
					str: "目标角色视为拥有所有武器牌的技能",
					ai_check(player, target) {
						return get.attitude(player, target) * 9;
					},
					init(player, skill) {
						const equip1 = lib.inpile.filter(name => get.subtype(name) === "equip1").map(name => ({ name }));
						if (equip1.length) {
							player.addAdditionalSkill(skill, get.skillsFromEquips(equip1));
						}
					},
					onremove(player, skill) {
						player.removeAdditionalSkill(skill);
					},
				},
			},
			spade: {
				//玄戈
				1: {
					str: "目标角色失去区域内黑桃牌后失去1点体力",
					ai_check(player, target) {
						return get.effect(target, { name: "losehp" }, player, player) * target.countCards("hej");
					},
					trigger: {
						player: "loseAfter",
						global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
					},
					filter(event, player) {
						const evt = event.getl(player),
							cards = [];
						if (evt) {
							cards.addArray(evt.cards2);
							cards.addArray(evt.js);
						}
						return cards.some(card => get.suit(card) === "spade");
					},
					async content(event, trigger, player) {
						await player.loseHp(1);
					},
					ai: {
						effect: {
							player(card, player, target) {
								let vcard = get.autoViewAs(card);
								if (vcard.cards.some(cardx => get.suit(cardx) === "spade")) {
									return [1, -2];
								}
							},
							target(card, player, target) {
								if (get.tag(card, "loseCard")) {
									return [1, -0.1];
								}
							},
						},
					},
				},
				2: {
					str: "目标角色的判定阶段进行一次【闪电】判定",
					ai_check(player, target) {
						return get.effect(target, { name: "shandian" }, target, player);
					},
					trigger: {
						player: "phaseJudgeBegin",
					},
					async content(event, trigger, player) {
						await player.executeDelayCardEffect("shandian");
					},
				},
				3: {
					str: "目标角色受到的伤害改为减体力上限",
					ai_check(player, target) {
						return -get.attitude(player, target) * 5;
					},
					trigger: {
						player: "damageBegin3",
					},
					async content(event, trigger, player) {
						trigger.cancel();
						await player.loseMaxHp(trigger.num);
					},
					ai: {
						effect: {
							target(card, player, target) {
								if (get.tag(card, "damage")) {
									return [0, -1, 0, 0];
								}
							},
						},
					},
				},
				4: {
					str: "目标角色受到的伤害翻倍",
					ai_check(player, target) {
						return -get.attitude(player, target) * 10;
					},
					trigger: {
						player: "damageBegin3",
					},
					async content(event, trigger, player) {
						trigger.num *= 2;
					},
					ai: {
						effect: {
							target(card, player, target) {
								if (get.is.damageCard(card)) {
									return 2;
								}
							},
						},
					},
				},
				5: {
					str: "目标角色的出牌阶段开始时对自己造成2点火焰伤害",
					ai_check(player, target) {
						return get.damageEffect(target, target, player, "fire");
					},
					trigger: {
						player: "phaseUseBegin",
					},
					async content(event, trigger, player) {
						await player.damage({ num: 2, nature: "fire" });
					},
				},
				6: {
					str: "目标角色的每个阶段开始时视为对自己使用【杀】",
					ai_check(player, target) {
						return get.effect(target, { name: "sha", isCard: true }, target, player) * 5;
					},
					trigger: {
						player: "phaseAnyBegin",
					},
					async content(event, trigger, player) {
						await player.useCard({
							card: { name: "sha", isCard: true },
							targets: [player],
							addCount: false,
						});
					},
				},
				7: {
					str: "目标角色随机获得两项不同的其他玄戈天命",
					ai_check(player, target) {
						return -get.attitude(player, target) * 20;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let num = 2;
						while (num-- > 0) {
							let numx = list.randomRemove();
							await addTianming(player, "spade", numx, get.rand(1, 3));
						}
					},
				},
				8: {
					str: "目标角色随机获得一项持续三轮次的玄戈天命",
					ai_check(player, target) {
						return -get.attitude(player, target) * 15;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let numx = list.randomRemove();
						await addTianming(player, "spade", numx, 3);
					},
				},
				9: {
					str: "目标角色每轮首次对其他角色施加负面效果改为对自己施加",
					ai_check(player, target) {
						return -get.attitude(player, target) * 14;
					},
					get trigger() {
						let trigger = get.copy(lib.jlsg.debuffSkill.trigger);
						trigger.global = trigger.player;
						delete trigger.player;
						delete this.trigger;
						this.trigger = trigger;
						return trigger;
					},
					filter(event, player) {
						if (player.getStorage("jlsg_kuijie_tianmingCount", { 49: 0 })["49"] >= 1) {
							return false;
						}
						let key = lib.jlsg.debuffSkill.translate[event.name];
						let bool = lib.jlsg.debuffSkill.getInfo(event, event.player, key).bool;
						if (!bool) {
							return false;
						}
						if (key == "damage") {
							return event.source === player;
						} else if (["loseHp", "loseMaxHp", "removeSkill", "link", "turnOver", "disableSkill"].includes(key)) {
							return event.getParent().player === player;
						} else if (key == "discard") {
							let discarder = event.discarder || event.getParent(2).player;
							return discarder === player;
						}
						return false;
					},
					async content(event, trigger, player) {
						player.addTempSkill("jlsg_kuijie_tianmingCount", "roundEnd");
						let map = player.getStorage("jlsg_kuijie_tianmingCount", {});
						map["49"] ??= 0;
						map["49"]++;
						player.setStorage("jlsg_kuijie_tianmingCount", map, true);
						let key = lib.jlsg.debuffSkill.translate[trigger.name],
							num;
						const { str } = lib.jlsg.debuffSkill.getInfo(trigger, trigger.player, key);
						game.log(player, "对", trigger.player, "施加的", `#y${str}`, "改为自己执行");
						if (trigger.name == "changeSkills") {
							num = trigger.removeSkill.length;
							trigger.removeSkill = [];
							await player.removeSkills(
								player
									.getSkills()
									.filter(skill => !lib.filter.skillDisabled(skill))
									.randomGets(num)
							);
						} else if (trigger.name == "lose") {
							num = trigger.cards.filter(card => {
								if (get.owner(card) !== trigger.player) {
									return false;
								}
								return ["h", "e"].includes(get.position(card));
							}).length;
							trigger.cards = trigger.cards.filter(card => {
								if (get.owner(card) == trigger.player) {
									return false;
								}
								return !["h", "e"].includes(get.position(card));
							});
							if (!trigger.cards.length) {
								trigger.cancel();
							}
							await player.randomDiscard({ position: "he", num });
						} else {
							if (key === "disableSkill") {
								trigger.cancel();
								player.addTempSkill("fengyin");
							} else {
								trigger.player = player;
							}
						}
					},
					ai: {
						effect: {
							target(card, player, target) {
								if (target === player) {
									return;
								} else if (target.getStorage("jlsg_kuijie_tianmingCount", { 49: 0 })["49"] >= 1) {
									return;
								}
								if (card.name == "tiesuo") {
									return [-1, 0, -1, 0];
								} else if (get.tag(card, "loseCard") && player !== target) {
									return [-1, 0, -1, 0];
								} else if (get.tag(card, "damage")) {
									return [-1, 0, -1, 0];
								} else if (get.tag(card, "loseHp")) {
									return [-1, 0, -1, 0];
								}
							},
						},
					},
				},
			},
			club: {
				//苍枢
				1: {
					str: "目标角色失去区域内梅花牌后随机弃置两张牌",
					ai_check(player, target) {
						return get.effect(target, { name: "guohe_copy2" }, target, player) * target.countCards("hej");
					},
					trigger: {
						player: "loseAfter",
						global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
					},
					filter(event, player) {
						const evt = event.getl(player),
							cards = [];
						if (evt) {
							cards.addArray(evt.cards2);
							cards.addArray(evt.js);
						}
						return cards.some(card => get.suit(card) === "club") && player.hasDiscardableCards(player, "he");
					},
					async content(event, trigger, player) {
						await player.randomDiscard({ position: "he", num: 2 });
					},
					ai: {
						effect: {
							player(card, player, target) {
								let vcard = get.autoViewAs(card);
								if (vcard.cards.some(cardx => get.suit(cardx) === "club") && player.hasDiscardableCards(player, "he")) {
									return [1, -2];
								}
							},
							target(card, player, target) {
								if (get.tag(card, "loseCard") && target.hasDiscardableCards(target, "he")) {
									return [1, -0.1];
								}
							},
						},
					},
				},
				2: {
					str: "目标角色的判定阶段进行一次【乐不思蜀】判定",
					ai_check(player, target) {
						return get.effect(target, { name: "lebu" }, player, player);
					},
					trigger: {
						player: "phaseJudgeBegin",
					},
					async content(event, trigger, player) {
						await player.executeDelayCardEffect("lebu");
					},
				},
				3: {
					str: "目标角色的摸牌改为摸一张牌",
					ai_check(player, target) {
						return -get.attitude(player, target) * 5;
					},
					trigger: {
						player: "drawBegin",
					},
					filter(event, player) {
						return event.num > 1;
					},
					async content(event, trigger, player) {
						trigger.num = 1;
					},
					ai: {
						effect: {
							target(card, player, target) {
								if (get.tag(card, "draw")) {
									return 0.1;
								}
							},
						},
					},
				},
				4: {
					str: "目标角色的回合开始时随机失去一个技能",
					ai_check(player, target) {
						return -get.attitude(player, target) * target.getSkills(null, false, false).length;
					},
					trigger: {
						player: "phaseBegin",
					},
					filter(event, player) {
						return player.getSkills(null, false, false).filter(skill => !skill.startsWith("jlsg_kuijie_tianming_")).length;
					},
					async content(event, trigger, player) {
						const skill = player
							.getSkills(null, false, false)
							.filter(skill => !skill.startsWith("jlsg_kuijie_tianming_"))
							.randomGet();
						await player.removeSkills(skill);
					},
				},
				5: {
					str: "目标角色的非锁定技无效",
					ai_check(player, target) {
						return -get.attitude(player, target) * target.getSkills(null, false).filter(skill => get.is.locked(skill, target)).length;
					},
					init(player, skill) {
						player.addAdditionalSkill(skill, "fengyin");
					},
					onremove(player, skill) {
						player.removeAdditionalSkill(skill);
					},
				},
				6: {
					str: "目标角色轮次开始时摸两张牌并翻至背面",
					ai_check(player, target) {
						return -get.attitude(player, target) * 3;
					},
					trigger: {
						global: "roundStart",
					},
					async content(event, trigger, player) {
						await player.draw({ num: 2 });
						await player.turnOver(true);
					},
				},
				7: {
					str: "目标角色随机获得两项不同的其他苍枢天命",
					ai_check(player, target) {
						return -get.attitude(player, target) * 20;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let num = 2;
						while (num-- > 0) {
							let numx = list.randomRemove();
							await addTianming(player, "club", numx, get.rand(1, 3));
						}
					},
				},
				8: {
					str: "目标角色随机获得一项持续三轮次的苍枢天命",
					ai_check(player, target) {
						return -get.attitude(player, target) * 15;
					},
					async content(event, trigger, player) {
						const { addTianming } = get.info("jlsg_kuijie"),
							list = Array.from({ length: 9 }, (c, i) => i + 1);
						list.remove(7, 8);
						let numx = list.randomRemove();
						await addTianming(player, "club", numx, 3);
					},
				},
				9: {
					str: "目标角色使用基本牌或非延时锦囊牌指定目标时，其自己也成为此牌的目标",
					ai_check(player, target) {
						return -get.attitude(player, target) * 14;
					},
					trigger: {
						player: "useCardToPlayer",
					},
					filter(event, player) {
						if (!event.isFirstTarget || event.targets.includes(player)) {
							return false;
						}
						return ["basic", "trick"].includes(get.type(event.card));
					},
					async content(event, trigger, player) {
						// useCardToPlayer 的 targets 与父事件指向同一数组，只需加入一次
						trigger.targets.push(player);
					},
					ai: {
						effect: {
							player(card, player, target, result1) {
								return [1, -Math.abs(result1)];
							},
						},
					},
				},
			},
		},
		async addTianming(player, type, num, expire) {
			const info = get.info("jlsg_kuijie").tianmingList[type][num],
				skill = `jlsg_kuijie_tianming_${type}_${num}`;
			if (num == 7 || num == 8) {
				await info.content(void 0, void 0, player);
				return;
			}
			if (!lib.skill[skill]) {
				game.broadcastAll(
					(skill, info, expire) => {
						lib.skill[skill] = {
							sub: true,
							sourceSkill: "jlsg_kuijie",
							charlotte: true,
							thundertext: true,
							forced: true,
							...info,
						};
						lib.translate[skill] = "天命";
						let str = info.str.slice().replace("目标角色", "你");
						lib.translate[skill + "_info"] = str;
						lib.dynamicTranslate[skill] = player => {
							const [expire, gameNum] = player.getStorage(skill, [1, 1]);
							let str = `(${gameNum}/${expire})` + lib.translate[skill + "_info"];
							return str;
						};
						game.finishSkill(skill);
					},
					skill,
					info,
					expire
				);
			}
			player.setStorage(skill, [expire, expire], true);
			player.addSkill(skill);
		},
		global: "jlsg_kuijie_tianming_round",
		subSkill: {
			tianming: {
				charlotte: true,
			},
			tianmingCount: {
				charlotte: true,
				onremove: true,
			},
			tianming_round: {
				charlotte: true,
				trigger: {
					global: "roundEnd",
				},
				filter(event, player) {
					return player.getSkills(null, false, false).some(skill => skill.startsWith("jlsg_kuijie_tianming_"));
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const skills = player.getSkills(null, false, false).filter(skill => skill.startsWith("jlsg_kuijie_tianming_"));
					skills.forEach(skill => {
						let [expire, gameNum] = player.getStorage(skill, [1, 1]);
						gameNum--;
						if (0 >= gameNum) {
							player.removeStorage(skill);
							player.removeSkill(skill);
						} else {
							player.setStorage(skill, [expire, gameNum], true);
						}
					});
				},
			},
		},
	},
};

export default skills;
