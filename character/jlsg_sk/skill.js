import { lib, game, ui, get, ai, _status } from "../../../../noname.js";
import { CacheContext } from "../../../../noname/library/cache/cacheContext.js";

/** @type { importCharacterConfig['skill'] } */
const skills = {
	jlsg_chaofeng: {
		audio: "ext:极略/audio/skill:2",
		usable: 4,
		trigger: {
			global: "damageBegin1",
		},
		filter(event, player) {
			return event.card?.name === "sha";
		},
		/**
		 * 评估弃置牌的收益，供触发判断与实际弃牌共用，保证选牌口径一致
		 * 弃红牌可摸二；若摸到的也是红牌且不是同一张，还可令伤害+1
		 * @param {Card} card
		 * @param {Player} player
		 * @param {Card} [drawn] 本次摸到的牌，触发判断阶段尚未摸牌故为空
		 */
		getDiscardScore(card, player, drawn) {
			let score = -get.useful(card, player);
			if (get.color(card) == "red") {
				score += 3.2;
				if (drawn && get.color(drawn) == "red" && card !== drawn) {
					score += 1.8;
				}
			}
			return score;
		},
		logTarget: "player",
		check(event, player) {
			const info = get.info("jlsg_chaofeng");
			const cards = player.getDiscardableCards(player, "he");
			const bestDiscard = Math.max(0, ...cards.map(card => info.getDiscardScore(card, player)));
			const victim = event.player;
			const attVictim = get.attitude(player, victim);
			// 基础收益：摸1弃1换牌 + 弃红摸2的期望 + 摸红视为使用【杀】的期望，减去最优弃牌代价
			let score = 2.5 + bestDiscard;
			if (attVictim < 0) {
				// 敌方受伤时可追伤、补刀，投入次数更划算
				score += -attVictim * 0.8;
				if (event.num + 1 >= victim.hp) {
					score += 1.5;
				}
			} else if (victim === player && player.hp <= 1) {
				// 自身濒危时过牌防守价值更高（不会对自己+1伤害）
				score += 1.5;
			}
			if (event.source && event.source !== player && get.attitude(player, event.source) < 0) {
				// 攻击者为敌方时，视为使用【杀】可形成反击
				score += -get.attitude(player, event.source) * 0.5;
			}
			return score > 0;
		},
		async content(event, trigger, player) {
			const { cards: drawnCards } = await player.draw(1).forResult();
			const drawn = drawnCards?.[0];
			if (!player.hasDiscardableCards(player, "he")) {
				return;
			}
			const { cards: discardedCards } = await player
				.chooseToDiscard({
					prompt: `###${get.translation(event.name)}###请弃置一张牌`,
					prompt2: `摸得牌为(${get.translation(drawn)})`,
					position: "he",
					forced: true,
					ai(card) {
						return get.info(event.name).getDiscardScore(card, get.player(), get.event().drawn);
					},
				})
				.set("drawn", drawn)
				.forResult();
			const discarded = discardedCards?.[0];
			const drawnRed = drawn && get.color(drawn) == "red";
			const discardedRed = discarded && get.color(discarded) == "red";
			if (drawnRed) {
				await player.chooseUseTarget({
					prompt: get.prompt(event.name),
					card: { name: "sha", isCard: true },
					nodistance: true,
					ai(target) {
						const evt = get.event();
						const { player, _get_card: card } = evt;
						const trigger = evt.getParent().getTrigger();
						// 不对自己与友方出杀；基础收益优先，再对连招目标加权
						if (get.attitude(player, target) >= 0) {
							return -10;
						}
						let score = get.effect_use(target, card, player, player);
						const victim = trigger.player;
						const source = trigger.source;
						if (target === victim && get.attitude(player, victim) < 0) {
							score += 1.5; // 追击本次被【杀】命中的敌方，延续输出链
						}
						if (target === source && get.attitude(player, source) < 0) {
							score += 1.2; // 反击本次出【杀】的敌方
						}
						return score;
					},
				});
			}
			if (discardedRed) {
				await player.draw(2);
			}
			if (drawnRed && discardedRed && drawn !== discarded && trigger.num > 0 && trigger.player.isIn()) {
				const result = await player
					.chooseBool(`###${get.translation(event.name)}###是否令此伤害+1？`)
					.set("ai", (event, player) => get.attitude(player, event.getTrigger().player) < 0)
					.forResult();
				if (result?.bool) {
					trigger.num++;
				}
			}
		},
		ai: {
			expose: 0.3,
			threaten: 1.2,
			result: {
				player: 1,
			},
			effect: {
				target(card, player, target) {
					if (player === target || (get.name(card, false) || card) !== "sha") {
						return;
					}
					// 对其出【杀】会给其过牌与反击机会，略微降低敌方AI的出杀收益评估
					return 0.9;
				},
			},
		},
	},
	jlsg_chuanhun: {
		limited: true,
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "enterGame",
			global: "phaseBefore",
		},
		enable: "phaseUse",
		getCopyableSkills(player, target) {
			return player.getSkills(null, false, false).filter(skill => {
				if (lib.jlsg.skillDisabled(skill, target)) {
					return false;
				}
				const info = get.info(skill);
				if (!info || info.zhuSkill || info.juexingji || info.hiddenSkill || info.dutySkill) {
					return false;
				}
				return true;
			});
		},
		filter(event, player, name) {
			if (name && event.name === "phase" && game.phaseNumber != 0) {
				return false;
			}
			return game.hasPlayer(target => target !== player && target.isIn() && get.info("jlsg_chuanhun").getCopyableSkills(player, target).length > 0);
		},
		filterTarget(card, player, target) {
			return target !== player && target.isIn() && get.info("jlsg_chuanhun").getCopyableSkills(player, target).length > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget: get.info(event.skill).filterTarget,
					ai(target) {
						return get.info("jlsg_chuanhun").ai.result.player(get.player(), target);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const target = event.targets?.[0];
			if (!target || !target.isIn()) {
				return;
			}
			const skills = get.info(event.name).getCopyableSkills(player, target);
			if (!skills.length) {
				return;
			}
			const result = await player
				.chooseButton({
					createDialog: [`###${get.translation(event.name)}###请选择一项技能令${get.translation(target)}获得其复制`, [skills, "skill"]],
					forced: true,
					ai(button) {
						return lib.jlsg.ai.aiSkillValue(button.link, get.player());
					},
				})
				.forResult();
			const skill = result?.links?.[0];
			if (skill) {
				target.addSkills(skill);
			}
		},
		ai: {
			order: 6,
			result: {
				player(player, target) {
					if (!target) {
						return 0;
					}
					const att = get.attitude(player, target);
					if (att <= 0) {
						return 0;
					}
					const skills = get.info("jlsg_chuanhun").getCopyableSkills(player, target);
					return Math.max(0, ...skills.map(skill => lib.jlsg.ai.aiSkillValue(skill, player)));
				},
			},
		},
	},
	jlsg_beizhu: {
		onremove(player, skill) {
			player.removeGaintag(skill);
		},
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return game.hasPlayer(current => current !== player && current.hasCards("h"));
		},
		filterTarget(card, player, target) {
			return target !== player && target.hasCards("h");
		},
		async content(event, trigger, player) {
			await player.loseHp();
			if (!player?.isIn()) {
				return;
			}
			const target = event.target;
			let cards = target.getGainableCards(player, "h");
			if (!cards.length) {
				game.log(target, "没有", player, "能获得的手牌");
				target.chat("不给！");
				return;
			}
			await player.gain({
				cards,
				source: target,
				animate: "giveAuto",
				log: true,
				gaintag: [event.name],
			});
			cards = player.getCards("h", card => card.hasGaintag(event.name));
			if (!cards.length) {
				player.chat("牌呢？");
				return;
			}
			const num = player.getHp();
			event.cards = cards;
			const result = await player
				.chooseControlList({
					prompt: `###${get.translation(event.name)}：请选择一项###然后你对你使用获得牌中的【杀】`,
					list: [`你本阶段内受到的前${get.cnNumber(num)}次负面效果改为其执行`, `该角色本阶段内受到的前${get.cnNumber(num)}次正面效果改为你执行`],
					forced: true,
					ai(event, player) {
						const cards = event.cards,
							num = player.getHp();
						const shas = cards.filter(card => get.name(card, false) === "sha");
						if (num <= 0 || !shas.length) {
							return 1;
						} else if (num < shas.filter(card => get.effect_use(player, card, player, player) < 0).length) {
							return 1;
						}
						return 0;
					},
				})
				.forResult();
			if (result?.control && result.control !== "cancel2" && num > 0) {
				game.log(player, "选择了转移前", get.cnNumber(num), "次", result.index === 0 ? "负面" : "正面", "效果");
				const skill = `${event.name}_${result.index === 0 ? "de" : ""}buff`;
				const targetx = result.index === 0 ? player : target;
				targetx.setStorage(skill, [targetx === player ? target : player, num], true);
				targetx.addTempSkill(skill, ["phaseUseAfter", "phaseAfter", "phaseBeforeStart"]);
			}
			const shas = cards.filter(card => get.name(card, false) === "sha");
			while (shas.length) {
				const sha = get.autoViewAs(shas.shift());
				sha.storage[event.name] = true;
				if (lib.jlsg.canUse(player, sha, player, false, false)) {
					await player.useCard({ card: sha, cards: sha.cards, targets: [player], addCount: false });
				}
			}
			player.removeGaintag(event.name);
		},
		ai: {
			order(item, player) {
				if (player.hp <= 1 || lib.jlsg.ai.aiNeedDefend(player)) {
					return 0;
				}
				if (player.hasCards("hs", card => get.tag(card, "draw") && player.hasUseTarget(card))) {
					return 0;
				}
				return 12;
			},
			result: {
				player(player, target) {
					if (!target || player.hp <= 1) {
						return 0;
					}
					const jlsgAi = lib.jlsg.ai,
						eff1 = get.effect(player, { name: "losehp" }, player, player) / 10,
						eff2 = jlsgAi.aiCardsValue(target.getCards("h"), player) / 10;
					return [1, eff1 + eff2 + (jlsgAi.aiNeedDefend(player) ? -1 : 0)];
				},
				target: -1,
			},
		},
		group: "jlsg_beizhu_shanAI",
		subSkill: {
			buff: {
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					mark(dialog, storage, player, evt, skill) {
						storage ??= player.getStorage(skill, []);
						const [target, num = 0] = storage;
						dialog.addText(`下${get.cnNumber(num)}次正面效果改为${get.translation(target)}(${get.cnNumber(target.getSeatNum(), true)}号位)执行`);
					},
				},
				trigger: {
					player: ["drawBefore", "recoverBefore", "gainMaxHpBefore", "phaseBefore", "changeSkillsBefore"],
				},
				filter(event, player) {
					const [target, num = 0] = player.getStorage("jlsg_beizhu_buff");
					if (!target?.isIn() || num <= 0) {
						return false;
					} else if (!event.isPhaseUsing(target)) {
						return false;
					} else if (event.name === "phase" && !event.skill) {
						return false;
					} else if (event.name === "changeSkills" && !event.addSkill.length) {
						return false;
					}
					return true;
				},
				logTarget: "player",
				forced: true,
				async content(event, trigger, player) {
					let [target, num = 0] = player.getStorage(event.name);
					player.setStorage(event.name, [target, --num], true);
					if (trigger.name === "changeSkills" && trigger.removeSkill.length) {
						const addSkill = trigger.addSkill.slice();
						trigger.addSkill = [];
						await player.addSkills(addSkill);
						game.log(target, "将", player, "获得的技能据为己有");
					} else {
						game.log(target, "将", player, "执行的效果改为自己执行");
						trigger.player = target;
					}
				},
				ai: {
					effect: {
						target(card, player, target) {
							const [targetx, num = 0] = target.getStorage("jlsg_beizhu_debuff");
							if (targetx?.isIn() || num <= 0 || player.storage.jlsg_beizhu_buff_check) {
								return;
							}
							player.setStorage("jlsg_beizhu_buff_check", true);
							const eff = get.effect(targetx, card, player, target) / 10;
							player.removeStorage("jlsg_beizhu_buff_check");
							if (card.name == "draw" && !target.isLinked()) {
								return [0, eff];
							} else if (get.tag(card, "draw")) {
								return [0, eff];
							} else if (get.tag(card, "recover")) {
								return [0, eff];
							}
						},
					},
				},
			},
			debuff: {
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					mark(dialog, storage, player, evt, skill) {
						storage ??= player.getStorage(skill, []);
						const [target, num = 0] = storage;
						dialog.addText(`下${get.cnNumber(num)}次负面效果改为${get.translation(target)}(${get.cnNumber(target.getSeatNum(), true)}号位)执行`);
					},
				},
				get trigger() {
					return lib.jlsg.debuffSkill.trigger;
				},
				filter(event, player) {
					const [target, num = 0] = player.getStorage("jlsg_beizhu_debuff");
					if (!target?.isIn() || num <= 0) {
						return false;
					}
					return lib.jlsg.debuffSkill.filter.apply(this, arguments);
				},
				logTarget(event, player) {
					const [target] = player.getStorage("jlsg_beizhu_debuff");
					return target;
				},
				forced: true,
				async content(event, trigger, player) {
					let [target, num = 0] = player.getStorage(event.name);
					player.setStorage(event.name, [target, --num], true);
					let key = lib.jlsg.debuffSkill.translate[trigger.name];
					const { str, num: number } = lib.jlsg.debuffSkill.getInfo(trigger, player, key);
					game.log(player, "将", `#y${str}`, "改为", target, "执行");
					if (trigger.name == "changeSkills") {
						const skills = target.getSkills(null, false, false).randomGets(number);
						trigger.removeSkill = [];
						if (skills.length) {
							await target.removeSkills(skills);
						}
					} else if (trigger.name == "lose") {
						const cards = trigger.cards.filter(card => {
							if (get.owner(card) == target) {
								return false;
							}
							// 需转移的是手牌/装备区的弃牌，原写法取反导致 cards 恒空
							return ["h", "e"].includes(get.position(card));
						});
						if (target.hasDiscardableCards(target, "he") && cards.length) {
							await target.randomDiscard({ num: cards.length });
						}
						trigger.cards.removeArray(cards);
						if (!trigger.cards.length) {
							trigger.cancel();
						}
					} else {
						trigger.player = target;
					}
				},
				ai: {
					effect: {
						target(card, player, target) {
							const [targetx, num = 0] = target.getStorage("jlsg_beizhu_debuff");
							if (targetx?.isIn() || num <= 0 || player.storage.jlsg_beizhu_debuff_check) {
								return;
							}
							player.setStorage("jlsg_beizhu_debuff_check", true);
							const eff = get.effect(targetx, card, player, target) / 10;
							player.removeStorage("jlsg_beizhu_debuff_check");
							if (card.name == "tiesuo" && !target.isLinked()) {
								return [0, eff];
							} else if (get.tag(card, "loseCard")) {
								return [0, eff];
							} else if (get.tag(card, "damage")) {
								return [0, eff];
							}
						},
					},
				},
			},
			shanAI: {
				charlotte: true,
				trigger: {
					player: "chooseToUseBefore",
				},
				filter(event, player) {
					const evt = event.getParent();
					if (evt.name !== "sha" || !evt.card.storage?.["jlsg_beizhu"]) {
						return false;
					}
					const [target, num = 0] = player.getStorage("jlsg_beizhu_debuff", []);
					return num > 0 && target?.isIn() && get.attitude(player, target) <= 0;
				},
				firstDo: true,
				silent: true,
				async content(event, trigger, player) {
					trigger.toUse = false;
				},
				ai: {
					noShan: true,
					skillTagFilter(player, tag, arg) {
						if (arg !== "use") {
							return false;
						}
						let event = get.event();
						const { card, source } = (function () {
							let count = 0;
							do {
								const evt = event.getParent(count, true, true);
								let name = evt?.skill || evt?.name;
								if (!name) {
									break;
								}
								if (name.startsWith("pre_")) {
									name = name.slice(4);
								}
								for (const suffix of ["_backup", "ContentBefore", "ContentAfter", "_cost"]) {
									if (name.endsWith(suffix)) {
										name = name.slice(0, name.lastIndexOf(suffix));
									}
								}
								if (!(name in lib.card) || !evt.card || !evt.player) {
									continue;
								}
								return { card: evt.card, source: evt.player };
							} while (count++ < 10);
							return {};
						})();
						if (card?.name !== "sha" || card.storage?.["jlsg_beizhu"]) {
							return false;
						}
						const [target, num = 0] = player.getStorage("jlsg_beizhu_debuff", []);
						if (num <= 0 || !target?.isIn() || get.attitude(player, target) > 0) {
							return false;
						}
					},
				},
			},
		},
	},
	jlsg_chongxu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCardAfter",
		},
		filter(event, player) {
			return player.countCards("h") < ui.discardPile.childElementCount;
		},
		forced: true,
		async content(event, trigger, player) {
			let num = 0;
			while (num < 2) {
				const cards = Array.from(ui.discardPile.childNodes),
					list = {};
				for (const card of cards) {
					const color = get.color(card, false);
					list[color] ??= [];
					list[color].push(card);
				}
				const info = Object.entries(list);
				const max = Math.max(...info.map(i => i[1].length));
				const infox = info.map(i => i[1]).filter(i => i.length === max);
				if (infox.length === 1 && num === 0) {
					let card = infox[0].randomGet();
					await player.gain({ cards: [card], animate: "gain2" });
				} else if (infox.length > 1) {
					game.log(player, "令下一次使用【杀】造成的伤害+1");
					let num = player.getStorage("jlsg_chongxu_buff", 0);
					player.setStorage("jlsg_chongxu_buff", ++num, true);
					player.addSkill("jlsg_chongxu_buff");
					break;
				}
				num++;
			}
		},
		subSkill: {
			buff: {
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					content: "下次使用【杀】造成的伤害+#",
				},
				trigger: {
					source: "damageBegin1",
				},
				filter(event, player) {
					if (event.card?.name !== "sha") {
						return false;
					}
					const names = ["sha", "useCard"];
					for (let i in names) {
						const name = names[i];
						const evt = event.getParent(Number(i) + 1);
						if (evt.name !== name || evt.player !== player) {
							return false;
						}
					}
					return player.getStorage("jlsg_chongxu_buff", 0) > 0;
				},
				silent: true,
				async content(event, trigger, player) {
					let add = player.getStorage(event.name, 0);
					player.removeSkill(event.name);
					trigger.num += add;
				},
			},
		},
	},
	jlsg_miaojian: {
		mod: {
			targetInRange(card) {
				if (card.storage?.jlsg_miaojian) {
					return true;
				}
			},
			cardUsable(card) {
				if (card.storage?.jlsg_miaojian) {
					return Infinity;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		viewAs: {
			name: "sha",
			storage: {
				jlsg_miaojian: true,
			},
		},
		filter(event, player) {
			if (player.countCards("h") < (player.getStat("skill")["jlsg_miaojian"] || 0) + 1) {
				return false;
			}
			const sha = get.autoViewAs({ name: "sha", storage: { jlsg_miaojian: true } }, "unsure");
			return game.hasPlayer(current => lib.jlsg.canUse(player, sha, current, true, true));
		},
		position: "h",
		selectCard() {
			const player = get.player();
			const num = (player.getStat("skill")["jlsg_miaojian"] || 0) + 1;
			return [num, num];
		},
		filterCard: lib.filter.all,
		check(card) {
			return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
		},
		selectTarget() {
			const player = get.player();
			const num = (player.getStat("skill")["jlsg_miaojian"] || 0) + 1;
			return [1, num];
		},
		filterTarget(card, player, target) {
			return lib.jlsg.canUse(player, card, target, true, true);
		},
		ai: {
			order(skill, player) {
				return get.order({ name: "sha" }, player) - 0.1;
			},
			result: {
				player: 1,
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "attack");
				},
			},
		},
		group: ["jlsg_miaojian_change"],
		global: "jlsg_miaojian_globalAI",
		subSkill: {
			change: {
				charlotte: true,
				locked: true,
				firstDo: true,
				trigger: {
					source: "damageBefore",
				},
				filter(event, player) {
					return event.card?.name === "sha" && event.card?.storage?.["jlsg_miaojian"];
				},
				async cost(event, trigger, player) {
					const target = trigger.player;
					const vcards = get.inpileVCardList(([type, num, name, nature]) => {
						if (type !== "trick" || name === "sha" || nature) {
							return false;
						}
						const vcard = get.autoViewAs({ name, nature, storage: { jlsg_miaojian: true } }, trigger.cards || []);
						return lib.jlsg.canUse(player, vcard, target, true, true);
					});
					if (!vcards.length) {
						return;
					}
					const result = await player
						.chooseButton({
							createDialog: [`###妙剑###是否修改${get.translation(trigger.card)}对${get.translation(trigger.player)}的效果`, [vcards, "vcard"]],
							ai({ link: [_, __, name] }) {
								const { player, target, evt } = get.event();
								return get.effect(target, get.autoViewAs({ ...evt.card, name }, evt.cards || []), player, player);
							},
						})
						.set("evt", trigger)
						.set("target", trigger.player)
						.forResult();
					event.result = {
						bool: result?.bool && result.links?.length,
						cost_data: result?.links?.[0],
					};
				},
				popup: false,
				async content(event, trigger, player) {
					const [type, _, name] = event.cost_data;
					const useCard = trigger.getParent(2);
					trigger.cancel(true, null, "notrigger");
					trigger.getParent().cancel(true, null, "notrigger");
					game.log(player, "将", trigger.card, "对", trigger.player, "的效果改为", `#g${get.translation(name)}`);
					useCard.originalName = useCard.card.name;
					useCard.card.name = name;
					useCard.jlsg_miaojian_check = true;
					if (!useCard.jlsg_miaojian) {
						useCard.jlsg_miaojian = true;
						useCard.pushHandler("onUseCard", (evt, option) => {
							if (evt.step === 11 && option.state === "end") {
								evt.num = evt.jlsg_miaojian_num;
								evt.effectedCount--;
							} else if (evt.step === 12 && option.state === "end") {
								if (evt.jlsg_miaojian_check) {
									evt.step = 11;
									delete evt.jlsg_miaojian_check;
								} else if (!get.info({ name: evt.card.name }).contentAfter) {
									evt.card.name = evt.originalName;
								} else {
									evt.step = 14;
								}
								useCard.jlsg_miaojian_num = useCard.num;
							} else if (evt.step === 14 && option.state === "end") {
								if (evt.num < evt.targets.length - 1 && !evt.cancelled && evt.card.name !== evt.originalName) {
									evt.jlsg_miaojian_num++;
									evt.step = 11;
								}
								evt.card.name = evt.originalName;
							}
						});
					}
				},
			},
			globalAI: {
				charlotte: true,
				trigger: {
					player: "chooseToUseBefore",
				},
				filter(event, player) {
					const evt = event.getParent();
					if (evt.name !== "sha" || !evt.card.storage?.["jlsg_miaojian"] || !evt.player.hasSkill("jlsg_miaojian")) {
						return false;
					}
					return get.attitude(player, evt.player) > 1;
				},
				firstDo: true,
				silent: true,
				async content(event, trigger, player) {
					trigger.toUse = false;
				},
				ai: {
					noShan: true,
					skillTagFilter(player, tag, arg) {
						if (arg !== "use") {
							return false;
						}
						let event = get.event();
						const { card, source } = (function () {
							let count = 0;
							do {
								const evt = event.getParent(count, true, true);
								let name = evt?.skill || evt?.name;
								if (!name) {
									break;
								}
								if (name.startsWith("pre_")) {
									name = name.slice(4);
								}
								for (const suffix of ["_backup", "ContentBefore", "ContentAfter", "_cost"]) {
									if (name.endsWith(suffix)) {
										name = name.slice(0, name.lastIndexOf(suffix));
									}
								}
								if (!(name in lib.card) || !evt.card || !evt.player) {
									continue;
								}
								return { card: evt.card, source: evt.player };
							} while (count++ < 10);
							return {};
						})();
						if (card?.name !== "sha" || card.storage?.["jlsg_miaojian"] || !source.hasSkill("jlsg_miaojian")) {
							return false;
						}
					},
				},
			},
		},
	},
	jlsg_lianhua_x: {
		audio: "ext:极略/audio/skill:2",
		beginMarkCount: 8,
		chargeSkill: 8,
		init(player, skill) {
			const num = lib.skill[skill].beginMarkCount;
			player.addCharge(num, false);
		},
		trigger: {
			target: "useCardToTargeted",
		},
		filter(event, player) {
			return player.countCharge() >= 8 && event.card.name === "sha";
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseBool({
					prompt: get.prompt(event.skill),
					prompt2: "消耗8点蓄力值，交换你的手牌和弃牌堆",
					ai(event, player) {
						const jlsgAi = lib.jlsg.ai,
							discardPile = Array.from(ui.discardPile.childNodes) || [],
							hs = player.getCards("h");
						return jlsgAi.aiCardsValue(discardPile, player) - jlsgAi.aiCardsValue(hs, player) > (jlsgAi.aiNeedDefend(player) ? 6 : 2);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			player.removeCharge(8);
			await game
				.loseAsync({
					player,
					cards: player.getCards("h"),
					animate: "gain2",
				})
				.setContent(async (event, trigger, player) => {
					event.visible = true;
					const { cards } = event;
					await player.lose({ cards, position: ui.discardPile }).set("type", "loseToDiscardpile").set("getlx", false).set("delay", false);
					game.log(player, "将", cards, "置入了弃牌堆");
					const discardPile = Array.from(ui.discardPile.childNodes);
					if (discardPile.length) {
						discardPile.removeArray(cards);
						player.$gain2(discardPile, true);
						await game.delay(0, get.delayx(500, 500));
						await player.gain({ cards: discardPile }).set("visible", Boolean(event.visible)).set("getlx", false);
					}
					await game.delayx();
				});
		},
		group: "jlsg_lianhua_x_addCharge",
		subSkill: {
			addCharge: {
				charlotte: true,
				onremove: true,
				trigger: {
					player: ["gainBefore", "gainAfter"],
					global: "loseAsyncAfter",
				},
				filter(event, player, name) {
					if (name === "gainBefore") {
						return event.cards.some(card => get.position(card) === "d");
					} else if (event.getlx !== false && player.hasStorage("jlsg_lianhua_x_addCharge")) {
						return true;
					}
					return event.getg?.(player)?.some(card => player.hasStorage("jlsg_lianhua_x_addCharge", card));
				},
				silent: true,
				async content(event, trigger, player) {
					if (event.triggername === "gainBefore") {
						player.markAuto(
							event.name,
							trigger.cards.filter(card => get.position(card) === "d")
						);
						return;
					} else if (trigger.getg(player).some(card => player.hasStorage(event.name, card))) {
						player.addCharge(1);
					}
					player.removeStorage(event.name);
				},
			},
		},
	},
	jlsg_duanfa: {
		mod: {
			targetInRange(card, player) {
				let vcard = get.autoViewAs(card);
				if (vcard.cards.some(i => i.hasGaintag?.("jlsg_duanfa"))) {
					return true;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		trigger: {
			player: ["enterGame"],
			global: ["phaseBefore"],
		},
		usable: 1,
		filter(event, player) {
			return event.name != "phase" || game.phaseNumber == 0;
		},
		check() {
			const player = get.player(),
				jlsgAi = lib.jlsg.ai;
			return player.hp > 1 && get.effect(player, { name: "draw" }, player, player) > 0 && jlsgAi.aiCardsValue(player.getCards("h", { color: "black" }), player) < 12;
		},
		async content(event, trigger, player) {
			await player.draw({ num: 2 });
			const hs = player.getDiscardableCards(player, "h", card => {
				if (get.color(card, player) !== "black") {
					return false;
				}
				return !card.classList.contains("jlsg_tempCard-glow") && !card.hasGaintag("eternal_zuoyou_manjuan");
			});
			if (!hs.length) {
				return;
			}
			const next = player.discard({ cards: hs });
			await next;
			const history = player.getHistory("lose", evt => evt.getParent() === next)[0];
			if (!history) {
				return;
			}
			let num = history.cards2.length,
				{ createTempCard } = lib.jlsg,
				cards = [];
			await player.draw({ num });
			while (num-- > 0) {
				let card = createTempCard("shunshou", undefined, undefined, undefined, true);
				if (card) {
					cards.push(card);
				}
			}
			if (cards.length) {
				await player.gain({ cards, animate: "draw2", log: true, gaintag: [event.name] });
			}
		},
		ai: {
			order: 3,
			result: {
				player: 1,
			},
		},
	},
	jlsg_qianxi: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		async content(event, trigger, player) {
			await player.draw({ num: 2 });
			if (!player.hasCards("h")) {
				return;
			}
			const { cards } = await player
				.chooseCard({
					prompt: `${get.translation(event.name)} :请展示一张手牌`,
					prompt2: "本回合与你距离为1的其他角色不能使用或打出与此牌颜色相同的牌，你使用与此牌牌名相同的牌无次数限制且对距离为1的角色造成的伤害+1。本阶段若你未使用与此牌牌名相同的牌，你跳过本回合的弃牌阶段。",
					position: "h",
					ai(card) {
						const { choice } = get.event();
						if (choice && choice === card.name) {
							return 20 - get.value(card);
						}
						return 0;
					},
					choice: (function () {
						let hs = player
							.getCards("h")
							.map(card => get.name(card))
							.unique();
						hs = hs.sort((a, b) => {
							return player.getUseValue(b, void 0, false) - player.getUseValue(a, void 0, false);
						});
						while (hs.length) {
							let name = hs.shift();
							if (!player.hasStorage(`${event.name}_effect`, name)) {
								return name;
							}
						}
						return false;
					})(),
				})
				.forResult();
			if (cards?.length) {
				await player.showCards(cards);
				player.markAuto(`${event.name}_global`, cards);
				player.addTempSkill(`${event.name}_effect`);
			}
		},
		global: "jlsg_qianxi_global",
		subSkill: {
			effect: {
				charlotte: true,
				onremove(player) {
					player.removeStorage("jlsg_qianxi_global");
				},
				mark: true,
				intro: {
					mark(dialog, storage, player, skill) {
						const cards = player.getStorage("jlsg_qianxi_global", []);
						if (cards.length) {
							dialog.add(cards);
						} else {
							return `没有【${get.translation(skill)}】牌`;
						}
					},
				},
				mod: {
					cardUsable(card, player, num) {
						const names = player
							.getStorage("jlsg_qianxi_global", [])
							.map(cardx => cardx.name)
							.unique();
						if (names.includes(get.name(card))) {
							return Infinity;
						}
					},
				},
				trigger: {
					player: ["useCard", "phaseUseAfter"],
				},
				filter(event, player) {
					const storage = player.getStorage("jlsg_qianxi_global", []);
					if (event.name == "useCard") {
						return storage.some(card => card.name == event.card.name);
					}
					const phaseUseList = game
						.getGlobalHistory("everything", evt => {
							if (evt.name !== "showCards" || evt.player !== player) {
								return false;
							}
							const useSkill = evt.getParent();
							if (useSkill.name !== "jlsg_qianxi" || useSkill.player !== player) {
								return false;
							}
							return evt.getParent("phaseUse").player === player;
						})
						.map(evt => [evt.cards?.[0], evt.getParent("phaseUse")]);
					if (!phaseUseList.length) {
						return false;
					}
					return !player.hasHistory("useCard", evt => {
						const phaseUse = evt.getParent("phaseUse");
						if (!phaseUseList.some(([card, evtx]) => evtx === phaseUse)) {
							return false;
						}
						return phaseUseList.some(([card]) => card.name === evt.card.name);
					});
				},
				forced: true,
				async content(event, trigger, player) {
					if (trigger.name == "useCard") {
						if (get.is.damageCard(trigger.card) && trigger.targets?.length) {
							const targets = trigger.targets.filter(target => get.distance(player, target) <= 1),
								map = trigger.customArgs;
							for (const target of targets) {
								const id = target.playerid;
								map[id] ??= {};
								if (typeof map[id].extraDamage != "number") {
									map[id].extraDamage = 0;
								}
								map[id].extraDamage++;
							}
						}
					} else {
						if (!player.skipList.includes("phaseDiscard")) {
							player.skip("phaseDiscard");
							game.log(player, "跳过了本回合的弃牌阶段");
						}
					}
				},
			},
			global: {
				charlotte: true,
				mod: {
					cardEnabled(card, player) {
						for (let current of game.players) {
							if (current == player || !current.hasSkill("jlsg_qianxi", null, false, false) || get.distance(player, current) > 1) {
								continue;
							}
							const colors = current.getStorage("jlsg_qianxi_global", []).map(info => get.color(info));
							if (colors.includes(get.color(card))) {
								return false;
							}
						}
					},
					cardSavable(card, player) {
						for (let current of game.players) {
							if (current == player || !current.hasSkill("jlsg_qianxi", null, false, false) || get.distance(player, current) > 1) {
								continue;
							}
							const colors = current.getStorage("jlsg_qianxi_global", []).map(info => get.color(info));
							if (colors.includes(get.color(card))) {
								return false;
							}
						}
					},
					cardRespondable(card, player) {
						for (let current of game.players) {
							if (current == player || !current.hasSkill("jlsg_qianxi", null, false, false) || get.distance(player, current) > 1) {
								continue;
							}
							const colors = current.getStorage("jlsg_qianxi_global", []).map(info => get.color(info));
							if (colors.includes(get.color(card))) {
								return false;
							}
						}
					},
				},
			},
		},
	},
	jlsg_caiyi: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCard",
		},
		prompt: "彩翼：是否弃置所有手牌并摸四张牌？",
		frequent: "check",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				hs = player.getCards("h");
			return hs.filter(card => player.getUseValue(card) > 0).length < 4 && !jlsgAi.aiNeedDefend(player) && jlsgAi.aiCardsValue(hs, player) <= 14;
		},
		async content(event, trigger, player) {
			let suits = [];
			if (player.hasCards("h")) {
				const next = player.modedDiscard({ cards: player.getCards("h") });
				await next;
				const { cards } = next;
				suits.addArray(cards.map(card => get.suit(card)));
			}
			const result = await player.draw({ num: 4 }).forResult();
			if (result?.bool && result.cards?.length) {
				suits.addArray(result.cards.map(card => get.suit(card)));
			}
			suits = suits.unique();
			if (suits.length > 3) {
				const result = await player
					.chooseTarget({
						prompt: "###彩翼：请选择一名角色###令其依次执行：横置、翻面、随机弃置两张牌、失去1点体力，然后令此技能于本回合内失效",
						ai(target) {
							return lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt");
						},
						forced: true,
					})
					.forResult();
				if (result?.bool && result.targets?.length) {
					player.logSkill("jlsg_caiyi", result.targets);
					const [target] = result.targets;
					await target.link(true);
					await target.turnOver();
					await target.randomDiscard({ num: 2 });
					await target.loseHp(1);
					player.tempBanSkill(event.name);
				}
			}
		},
	},
	jlsg_guili: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseAfter",
		},
		filter(event, player) {
			return !event.skill && event.getParent().name == "phaseLoop";
		},
		forced: true,
		async content(event, trigger, player) {
			player.insertPhase(event.name);
			player.addSkill(`${event.name}_start`);
		},
		subSkill: {
			start: {
				charlotte: true,
				trigger: {
					player: "phaseBegin",
				},
				filter(event, player) {
					return event.skill == "jlsg_guili";
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					player.addTempSkill("jlsg_guili_over");
					player.removeSkill(event.name);
				},
			},
			over: {
				charlotte: true,
				trigger: {
					player: "phaseEnd",
				},
				filter(event, player) {
					return !player.hasHistory("sourceDamage", evt => evt.getParent("phase") === event);
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					await player.turnOver();
					player.removeSkill(event.name);
				},
			},
		},
	},
	jlsg_zhengyi: {
		audio: "ext:极略/audio/skill:2",
		enable: ["chooseToUse", "chooseToRespond"],
		hiddenCard(player, name) {
			if (get.type(name) != "basic") {
				return false;
			} else if (player.isPhaseUsing()) {
				return player.countCards("h") - player.hp == 1;
			} else if (_status.currentPhase != player) {
				return player.hp - player.countCards("h") == 1;
			}
			return false;
		},
		filter(event, player) {
			if (player.isPhaseUsing() && player.countCards("h") - player.hp != 1) {
				return false;
			} else if (_status.currentPhase != player && player.hp - player.countCards("h") != 1) {
				return false;
			}
			for (let i of lib.inpile) {
				if (get.type(i) != "basic") {
					continue;
				} else if (event.filterCard(get.autoViewAs({ name: i, isCard: true }, []), player, event)) {
					return true;
				} else if (i == "sha" && lib.inpile_nature.some(nat => event.filterCard(get.autoViewAs({ name: i, nature: nat, isCard: true }, []), player, event))) {
					return true;
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.inpileVCardList(([type]) => type === "basic");
				return ui.create.dialog("整毅", [list, "vcard"]);
			},
			filter(button, player) {
				const evt = get.event().getParent(),
					vcard = get.autoViewAs({ name: button.link[2], nature: button.link[3], isCard: true }, []);
				return evt.filterCard(vcard, player, evt);
			},
			check(button) {
				const player = get.player(),
					evt = get.event().getParent(),
					vcard = get.autoViewAs({ name: button.link[2], nature: button.link[3], isCard: true }, []);
				if (evt.type != "phase") {
					return get.order(vcard, player);
				}
				return player.getUseValue(vcard);
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_zhengyi_backup"));
				backup.viewAs = {
					name: links[0][2],
					nature: links[0][3],
					suit: "none",
					number: undefined,
					isCard: true,
				};
				return backup;
			},
			prompt(links, player) {
				let str = "视为使用或打出" + get.translation({ name: links[0][2], nature: links[0][3] });
				if (player.hp <= player.countCards("h")) {
					str = "弃置一张手牌，" + str;
				}
				return str;
			},
		},
		ai: {
			order: 6,
			threaten: 1.3,
			respondSha: true,
			respondShan: true,
			fireAttack: true,
			skillTagFilter(player) {
				return _status.currentPhase == player ? player.countCards("h") - player.hp == 1 : player.hp - player.countCards("h") == 1;
			},
			result: {
				player: 1,
			},
		},
		subSkill: {
			backup: {
				position: "he",
				selectCard() {
					if (get.player().isPhaseUsing()) {
						return [1, 1];
					}
					return [0, 0];
				},
				filterCard(card, player, event) {
					if (player.isPhaseUsing()) {
						return lib.filter.cardDiscardable(card, player, event);
					}
					return false;
				},
				check(card) {
					return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
				},
				ignoreMod: true,
				popname: true,
				log: false,
				async precontent(event, trigger, player) {
					if (!event.result?.bool) {
						return;
					} else if (player.isPhaseUsing() && !event.result?.cards.length) {
						return;
					}
					player.logSkill("jlsg_zhengyi");
					if (player.isPhaseUsing()) {
						await player.discard({ cards: event.result.cards });
					} else {
						await player.draw({ num: 1 });
					}
					const viewAs = {
						name: event.result.card.name,
						nature: event.result.card.nature,
						isCard: true,
					};
					event.result.card = viewAs;
					event.result.cards = [];
				},
			},
		},
	},
	jlsg_wusheng: {
		audio: "ext:极略/audio/skill:1",
		inherit: "wusheng",
	},
	jlsg_quanlue: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseUseBegin",
		},
		filter(event, player) {
			return player.hasCards("h");
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return game.hasPlayer(cur => get.attitude(player, cur) < 0);
		},
		async content(event, trigger, player) {
			await player.showHandcards();
			event.list = player
				.getCards("h")
				.map(card => get.suit(card))
				.unique();
			const result = await player
				.chooseControl({
					controls: event.list,
					ai(event, player) {
						const jlsgAi = lib.jlsg.ai;
						return event.list.map(suit => [suit, player.countCards("h", { suit }) * 2 - jlsgAi.aiCardsValue(player.getCards("h", { suit }), player)]).reduce((result, info) => (info[1] > result[1] ? info : result))[0];
					},
				})
				.forResult();
			if (!result?.control || result.control == "cancel2") {
				return;
			}
			game.log(player, "选择了", get.translation(result.control + "2") + get.translation(result.control));
			player.popup("权略" + get.translation(result.control + "2") + get.translation(result.control));
			await player.draw(player.countCards("h", { suit: result.control }));
			player.addTempSkill("jlsg_quanlue_effect");
			player.setStorage("jlsg_quanlue_effect", result.control, true);
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove: true,
				trigger: {
					player: "phaseUseAfter",
				},
				forced: true,
				async content(event, trigger, player) {
					await player.showHandcards();
					await player.modedDiscard({
						cards: player.getCards("h", card => get.suit(card) == player.getStorage(event.name, null)),
					});
					player.removeSkill(event.name);
				},
			},
		},
		ai: {
			effect: {
				player(card, player) {
					if (!player.getStorage("jlsg_quanlue_effect", null)) {
						return;
					}
					if (get.event().dying) {
						return get.attitude(player, get.event().dying);
					}
					if (get.suit(card) == player.getStorage("jlsg_quanlue_effect", null) && get.type(card) != "equip") {
						if (get.type(card) == "basic") {
							return [0, 1];
						}
						if (card.name == "wugu") {
							return;
						}
						return [1, 0.5];
					}
				},
			},
		},
	},
	jlsg_huaiju: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			get player() {
				return lib.phaseName.map(i => i + "End");
			},
		},
		filter(event, player) {
			return player.countCards("h") == 3;
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseControl("摸牌", "弃牌", "cancel2")
				.set("prompt", get.prompt(event.skill))
				.set("prompt2", "你可以摸一张牌或弃置两张牌")
				.set("ai", (event, player) => {
					const drawEff = get.effect(player, { name: "draw" }, player, player),
						discardEff = get.effect(player, { name: "guohe_copy2" }, player, player);
					if (drawEff >= discardEff) {
						return "摸牌";
					}
					return "弃牌";
				})
				.forResult();
			event.result = {
				bool: result?.control && result?.control != "cancel2",
				cost_data: result?.control,
			};
		},
		async content(event, trigger, player) {
			const control = event.cost_data;
			if (control == "摸牌") {
				await player.draw(1);
			} else {
				await player.chooseToDiscard("he", 2, true);
			}
		},
	},
	jlsg_huntian: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "loseAfter",
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			if (event.type != "discard" || event.getlx === false) {
				return false;
			}
			const evt = event.getl?.(player);
			if (evt?.cards2?.length) {
				return evt.cards2.someInD("d");
			}
			return false;
		},
		async cost(event, trigger, player) {
			const cards = trigger.getl(player).cards2.filterInD("d");
			const result = await player
				.chooseToMove("浑天：将任意张牌置于牌堆顶，然后从牌堆中获得与这些牌类别各不同的一张牌")
				.set("list", [["本次弃置的牌", cards], ["牌堆顶"]])
				.set("filterOk", moved => moved[1].length > 0)
				.set("processAI", function (list) {
					let cards = list[0][1].slice(0),
						cards2 = [];
					for (let card of cards) {
						if (cards2.some(cardx => get.type(cardx) == get.type(card))) {
							continue;
						}
						cards2.add(card);
						if (cards2.length > 1) {
							break;
						}
					}
					return [[], cards2];
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				cards: result?.moved?.[1] || [],
			};
		},
		async content(event, trigger, player) {
			game.log(player, "将", event.cards, "置于了牌堆顶");
			while (event.cards.length) {
				ui.cardPile.insertBefore(event.cards.pop().fix(), ui.cardPile.firstChild);
			}
			let types = ["basic", "trick", "equip"].filter(type => !event.cards.some(card => get.type(card) == type));
			if (!types.length) {
				return;
			}
			let card = get.cardPile2(card => {
				let type = get.type(card);
				return types.includes(type);
			}, "random");
			if (card) {
				await player.gain(card, "gain2");
			}
		},
	},
	jlsg_cangshu: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		trigger: { global: "useCard" },
		filter(event, player) {
			if (event.player == player || get.type(event.card) != "trick") {
				return false;
			}
			return player.countCards("h", { type: "basic" });
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard(`###${get.prompt(event.skill)}###交给其一张基本牌，获得${get.translation(trigger.card)}并令此牌无效`)
				.set("filterCard", (card, player, event) => {
					if (get.type(card) != "basic") {
						return false;
					}
					return lib.filter.canBeGained(card, get.event().target, player, event);
				})
				.set("ai", card => {
					const evt = get.event();
					if (evt.att < 0) {
						return lib.jlsg.ai.aiCardWeight(card, evt.target, get.player()) + lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) * 0.5;
					}
					return 0;
				})
				.set("target", trigger.player)
				.set("att", get.attitude(player, trigger.player))
				.forResult();
		},
		async content(event, trigger, player) {
			await trigger.player.gain(event.cards, player, "giveAuto");
			if (trigger.cards) {
				await player.gain(trigger.cards, "gain2");
			}
			game.log(player, "取消了", trigger.card, "的结算");
			trigger.all_excluded = true;
		},
	},
	jlsg_kanwu: {
		audio: "ext:极略/audio/skill:1",
		enable: ["chooseToUse", "chooseToRespond"],
		hiddenCard(player, name) {
			if (get.type(name) != "basic") {
				return false;
			}
			return _status.currentPhase != player && player.countCards("h", card => get.type2(card) == "trick");
		},
		filter(event, player) {
			if (_status.currentPhase == player || !player.countCards("h", card => get.type2(card) == "trick")) {
				return false;
			}
			for (let i of lib.inpile) {
				if (get.type(i) != "basic") {
					continue;
				}
				if (event.filterCard(get.autoViewAs({ name: i }, []), player, event)) {
					return true;
				}
				if (i == "sha" && lib.inpile_nature.some(nat => event.filterCard(get.autoViewAs({ name: i, nature: nat }, []), player, event))) {
					return true;
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.inpileVCardList(([type]) => type == "basic");
				return ui.create.dialog("勘误", [list, "vcard"]);
			},
			filter(button, player) {
				const evt = get.event().getParent();
				return evt.filterCard({ name: button.link[2], nature: button.link[3] }, player, evt);
			},
			check({ link: [_, __, name, nature] }) {
				if (get.info({ name })?.notarget) {
					return get.order({ name });
				}
				return get.player().getUseValue({ name, nature });
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_kanwu_backup"));
				backup.viewAs = {
					name: links[0][2],
					nature: links[0][3],
					suit: "none",
					number: "none",
					isCard: true,
				};
				return backup;
			},
			prompt(links, player) {
				return "弃置一张锦囊牌，视为使用或打出" + get.translation({ name: links[0][2], nature: links[0][3] });
			},
		},
		ai: {
			respondSha: true,
			fireAttack: true,
			skillTagFilter(player) {
				return _status.currentPhase != player && player.countCards("he", card => get.type2(card) == "trick");
			},
			order: 6,
			result: {
				player: 1,
			},
		},
		subSkill: {
			backup: {
				filterCard(card) {
					return get.type2(card) == "trick";
				},
				ai1(card) {
					return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
				},
				log: false,
				popname: true,
				async precontent(event, _, player) {
					let card = event.result.cards[0];
					event.card = card;
					player.logSkill("jlsg_kanwu");
					await player.discard(card);
					event.result.card = get.autoViewAs({ ...event.result.card, cards: undefined }, []);
					event.result.cards = [];
				},
			},
		},
	},
	jlsg_huage: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		selectTarget: -1,
		filterTarget: lib.filter.all,
		async content(event, trigger, player) {
			const target = event.target;
			if (!target.hasDiscardableCards(target, "he")) {
				return;
			}
			const result = await target
				.chooseToDiscard({
					prompt: "化戈：请弃置至少一张牌，弃置的牌中每有【杀】，你便摸一张牌",
					position: "he",
					selectCard: [1, Infinity],
					ai: card => {
						if (card.name == "sha") {
							return 6 - get.value(card);
						}
						return -get.useful(card);
					},
					forced: true,
					delay: false,
				})
				.forResult();
			let num = 0;
			if (result?.bool && result.cards?.length) {
				num = result.cards.filter(card => card.name == "sha").length;
			}
			if (num > 0) {
				await target.draw({ num });
			} else {
				await game.delayx(0.8);
			}
		},
		ai: {
			order: 20,
			result: {
				player: 1,
				target(player, target) {
					return target.countCards("h", "sha") > 0 ? lib.jlsg.ai.aiTargetScore(player, target, "disrupt") : 0;
				},
			},
		},
	},
	jlsg_muyi: {
		audio: "ext:极略/audio/skill:2",
		marktext: "仪",
		intro: {
			name: "母仪",
			content(storage, player) {
				return "当前回合结束时，你需交给" + get.translation(storage[0]) + get.cnNumber(storage[1]) + "张牌";
			},
		},
		trigger: { global: "phaseEnd" },
		filter(event, player) {
			return player.hasStorage("jlsg_muyi");
		},
		forced: true,
		logTarget(event, player) {
			return player.getStorage("jlsg_muyi")[0];
		},
		async content(event, trigger, player) {
			let [target, num] = player.getStorage(event.name);
			num = Math.min(player.countGainableCards(target, "he"), num);
			if (target?.isIn() && num > 0) {
				await player.chooseToGive({
					target,
					prompt: `${get.translation(event.name)}：交给${get.translation(target)}${get.cnNumber(num)}张牌`,
					position: "he",
					selectCard: [num, num],
					ai(card) {
						return 10 - get.value(card);
					},
					forced: true,
					allowChooseAll: true,
				});
			}
			player.removeStorage(event.name, true);
		},
		global: ["jlsg_muyi_global"],
		subSkill: {
			global: {
				trigger: { player: "phaseZhunbeiBegin" },
				filter(event, player) {
					return game.hasPlayer(current => {
						if (current == player || !current.hasSkill("jlsg_muyi")) {
							return false;
						}
						return player.hasGainableCards(current, "he");
					});
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseCardTarget({
							prompt: get.prompt(event.skill),
							prompt2: `你可以交给一名拥有【母仪】的其他角色至多两张牌，其本回合结束后交还给你等量张牌。`,
							selectCard: [1, 2],
							ai1(card) {
								if (get.position(card) == "e") {
									return 7 - get.value(card);
								}
								return 2 - get.useful(card);
							},
							filterTarget(card, player, target) {
								return player != target && target.hasSkill("jlsg_muyi");
							},
							ai2(target) {
								const player = get.player(),
									cards = ui.selected.cards;
								const att = get.attitude(player, target);
								return get.value(cards, target) * att;
							},
						})
						.forResult();
				},
				async content(event, trigget, player) {
					await player.give(event.cards, event.targets[0]);
					event.targets[0].setStorage("jlsg_muyi", [player, event.cards.length], true);
				},
			},
		},
	},
	jlsg_diezhang: {
		mod: {
			aiOrder(player, card, num) {
				if (typeof card == "object" && player.isPhaseUsing()) {
					const evt = player.getLastUsed();
					if (evt && evt.card && evt.card.number && evt.card.number === card.number) {
						return num + 10;
					}
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "useCard" },
		filter(event, player) {
			if (!player.isPhaseUsing()) {
				return false;
			}
			let evt = player.getHistory("useCard", evt => evt != event);
			if (!evt.length) {
				return false;
			}
			evt = evt[evt.length - 1];
			return get.number(evt.card) < get.number(event.card);
		},
		frequent: true,
		async content(event, trigger, player) {
			await player.draw({ num: 1 });
		},
	},
	jlsg_xiongyi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.hp == 1 || player.countCards("h") == 0;
		},
		forced: true,
		async content(event, trigger, player) {
			if (player.hp == 1) {
				await player.recover(1);
			}
			if (player.countCards("h") == 0) {
				await player.draw({ num: 2 });
			}
		},
	},
	jlsg_sijian: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (player.countCards("h") || player.getHp() <= 0) {
				return false;
			}
			let evt = event.getl(player);
			return evt && evt.hs && evt.hs.length;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget(card, player, target) {
						return target.hasDiscardableCards(player, "he");
					},
					ai(target) {
						return get.effect(target, { name: "guohe_copy2" }, get.player(), get.player());
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			let num = Math.min(player.getHp(), target.countDiscardableCards(player, "he"));
			if (num > 0) {
				await player.discardPlayerCard({
					target,
					position: "he",
					selectButton: [num, num],
					forced: true,
				});
			}
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_gangzhi: {
		audio: "ext:极略/audio/skill:2",
		logAudio(event, player) {
			if (player.countDiscardableCards(player, "h")) {
				return ["ext:极略/audio/skill/jlsg_gangzhi1.mp3"];
			}
			return ["ext:极略/audio/skill/jlsg_gangzhi2.mp3"];
		},
		trigger: { player: "damageBegin4" },
		filter(event, player) {
			if (event.num < 1) {
				return false;
			}
			if (!player.countCards("h")) {
				return true;
			}
			if (player.countDiscardableCards(player, "h")) {
				return true;
			}
			return false;
		},
		check(event, player) {
			if (player.hp <= 1) {
				return true;
			}
			let eff = get.info("jlsg_gangzhi").ai.effect.target(event.card, event.source, player);
			if (!eff) {
				if (!player.countCards("h")) {
					if (!player.hasFriend() && (!player.isTurnedOver() || player.hp == 1)) {
						eff = 1;
					} else if (player.isTurnedOver()) {
						eff = [0, player.maxhp];
					}
				} else {
					if (!player.hasFriend()) {
						eff = [1, 0];
					} else {
						eff = [0.6, -0.4 * (player.countCards("h") - (player.hasSkill("jlsg_sijian") ? player.hp : 0))];
					}
				}
			}
			let num = player.getCards("h").reduce((n, c) => n + player.getUseValue(c), 0) / (player.countCards("h") + 1);
			if (Array.isArray(eff)) {
				return event.num + Math.abs(eff[1]) > num;
			}
			return event.num > num;
		},
		prompt(event, player) {
			let str = "刚直：是否";
			if (!player.countCards("h")) {
				str += "将武将牌翻面，然后将手牌数补至体力上限";
			} else {
				str += "弃置所有手牌，然后防止此伤害";
			}
			return str;
		},
		async content(event, trigger, player) {
			if (!player.countCards("h")) {
				await player.turnOver();
				await player.drawTo(player.maxHp);
			} else {
				await player.discard(player.getDiscardableCards(player, "h"));
				trigger.cancel();
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			maixie_defend: true,
			effect: {
				target(card, player, target) {
					if (player && player.hasSkillTag("jueqing", false, target)) {
						return;
					}
					if (!get.tag(card, "damage")) {
						return;
					}
					if (target.countCards("h") != 0) {
						if (!target.hasFriend()) {
							return;
						}
						return [0.6, -0.4 * (target.countCards("h") - (target.hasSkill("jlsg_sijian") ? target.hp : 0))];
					} else {
						if (!target.hasFriend() && (!target.isTurnedOver() || target.hp == 1)) {
							return;
						}
						return target.isTurnedOver() ? [0, 4] : 0.5;
					}
				},
			},
		},
	},
	jlsg_yanxi: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
		filter(event, player) {
			return !player.countCards("e");
		},
		frequent: true,
		async content(event, trigger, player) {
			await player.draw();
		},
	},
	jlsg_zhige: {
		audio: "ext:极略/audio/skill:1",
		hiddenCard(player, name) {
			if (["sha", "shan"].includes(name)) {
				return player.countCards("e");
			}
		},
		enable: "chooseToUse",
		filter(event, player) {
			const es = player.getCards("e");
			if (!es.length) {
				return false;
			}
			for (let name of ["sha", "shan"]) {
				const card = get.autoViewAs({ name }, es);
				get.event()._get_card = card;
				if (
					es.some(card => {
						let mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
						return mod2 === false;
					})
				) {
					continue;
				}
				delete get.event()._get_card;
				if (event.filterCard(card, player, event)) {
					return true;
				}
			}
			delete get.event()._get_card;
			return false;
		},
		direct: true,
		chooseButton: {
			dialog(event, player) {
				const es = player.getCards("e");
				let list = [];
				for (let name of ["sha", "shan"]) {
					const card = get.autoViewAs({ name }, es);
					get.event()._get_card = card;
					if (
						es.some(card => {
							let mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
							return mod2 === false;
						})
					) {
						continue;
					}
					delete get.event()._get_card;
					if (event.filterCard(card, player, event)) {
						list.add(["basic", "", name]);
					}
				}
				delete get.event()._get_card;
				let dialog = ui.create.dialog("止戈", [list, "vcard"], "hidden");
				if (list.length == 1) {
					dialog.direct = true;
				}
				return dialog;
			},
			check(button) {
				return get.order({ name: button.link[2] }, get.player());
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_zhige_backup"));
				backup.viewAs = { name: links[0][2], cards: player.getCards("e") };
				return backup;
			},
			prompt(links, player) {
				return `将装备区内所有牌当做${get.translation(links[0][2])}使用`;
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_zhige",
				position: "e",
				selectCard: -1,
				filterCard: () => true,
				popname: true,
			},
		},
		ai: {
			respondSha: true,
			respondShan: true,
			skillTagFilter(player) {
				if (player.countCards("e") <= 0) {
					return false;
				}
			},
			order: 1,
			result: {
				player: 1,
			},
		},
	},
	jlsg_wangsi: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "damageEnd" },
		filter(event, player) {
			return event.source && event.source != player && event.source.hasCards("h");
		},
		logTarget: "source",
		frequent: "check",
		check(event, player) {
			return get.attitude(player, event.source) < 0 && event.source.countCards("h", { color: "red" }) > 0;
		},
		async content(event, trigger, player) {
			await player.viewHandcards(trigger.source);
			await player.discardPlayerCard({
				target: trigger.source,
				position: "h",
				visible: true,
				filterButton(button) {
					return get.color(button.link) == "red";
				},
				ai(button) {
					return lib.jlsg.ai.aiCardWeight(button.link, get.event().target, get.player());
				},
			});
		},
		ai: {
			maixie_defend: true,
		},
	},
	jlsg_shangyi: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			if (player == target) {
				return false;
			} else if (["identity", "guozhan"].includes(get.mode())) {
				return true;
			}
			return target.countCards("h") > 0;
		},
		async content(event, trigger, player) {
			const target = event.target;
			await target.viewHandcards(player);
			let result,
				control = "手牌";
			if (get.mode() == "identity") {
				result = await player
					.chooseControl({
						prompt: `选择要查看${get.translation(target)}的内容`,
						controls: ["身份", "手牌"],
						ai(event, player) {
							if (event.target.identityShown || player.hasStorage("zhibi", event.target)) {
								return 1;
							}
							return 0;
						},
					})
					.forResult();
				if (result?.control && result.control != "cancel2") {
					control = result.control;
					game.log(player, "观看了", target, "的", control);
				}
			} else if (get.mode() == "guozhan") {
				const controls = [];
				if (target.hasCards("h")) {
					controls.push("手牌");
				}
				if (target.isUnseen(0)) {
					controls.push("主将");
				}
				if (target.isUnseen(1)) {
					controls.push("副将");
				}
				if (!controls.length) {
					return;
				}
				control = controls[0];
				if (controls.length > 1) {
					result = await player
						.chooseControl({
							controls,
							ai() {
								return Math.max(0, controls.indexOf("手牌"));
							},
						})
						.forResult();
					control = result.control;
				}
				if (control === "手牌") {
					game.log(player, "观看了", target, "的手牌");
				} else if (control === "主将") {
					game.log(player, "观看了", target, "的主将");
				} else {
					game.log(player, "观看了", target, "的副将");
				}
			}
			if (control == "手牌") {
				await player.viewHandcards(target);
				await player.discardPlayerCard({
					target,
					position: "h",
					visible: true,
					filterButton({ link }) {
						return get.color(link) == "black";
					},
				});
			} else {
				event.videoId = lib.status.videoId++;
				if (event.isMine()) {
					createDialog(player, target, control == "主将" ? 1 : 2, event.videoId);
				} else if (event.isOnline()) {
					event.player.send(createDialog, player, target, control == "主将" ? 1 : 2, event.videoId);
				}
				player.markAuto("zhibi", [target]);
				await game.delay(3);
				game.broadcastAll("closeDialog", event.videoId);
			}
			return;

			function createDialog(player, target, type, id) {
				let dialog, card;
				if (get.mode() == "identity") {
					target.setIdentity();
					const identity = target.identity;
					dialog = ui.create.dialog(`${get.translation(target)}的身份牌<br>`, "forcebutton");
					card = ui.create.identityCard(identity);
					dialog.videoId = id;
					const buttons = ui.create.div(".buttons", dialog.content);
					setTimeout(() => {
						buttons.appendChild(card);
						dialog.open();
						ui.create.cardSpinning(card);
					}, 50);
				} else if (get.mode() == "guozhan") {
					dialog = ui.create.dialog(`${get.translation(target)}的${type == 1 ? "主" : "副"}将<br>`, "forcebutton");
					card = ui.create.buttonPresets["character"](target["name" + type]);
					dialog.videoId = id;
					const buttons = ui.create.div(".buttons", dialog.content);
					buttons.appendChild(card);
				} else {
					return;
				}
			}
		},
		ai: {
			order: 4,
			result: {
				target(player, target) {
					const enemy = get.attitude(player, target) < 0,
						cards = target.getCards("h", { color: "black" });
					return enemy ? lib.jlsg.ai.aiCardsValue(cards, player) / 3 + lib.jlsg.ai.aiTargetScore(player, target, "disrupt") * 0.2 : -1;
				},
			},
			/*
			result: {
			  target(player, target) {
			    let result = 0;
			    if (target.hasSkillTag('noe')) result += 4 + target.countCards('e');
			    if (target.hasSkillTag('nolose') || target.hasSkillTag('nodiscard')) result += 5 + target.countCards('he') / 2;
			    if (target.hasCard(function (card) {
			      return ['baiyin', 'rewrite_baiyin'].includes(card.name);
			    }, 'e') && target.isDamaged()) return 10 + result;
			    if (target.hasCard(function (card) {
			      const baiyin = ['baiyin', 'rewrite_baiyin'].includes(card.name);
			      const bol = true;
			      return get.color(card) == 'black' && (baiyin && (target.isDamaged() ? !bol : bol));
			    }, 'e')) return -6 + result;
			    return -5 + result;
			  },
			}
			*/
		},
	},
	jlsg_kuangzheng: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "phaseEnd" },
		filter(event, player) {
			return game.hasPlayer(function (current) {
				return current.isLinked() || current.isTurnedOver();
			});
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					ai(target) {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai;
						let eff = 0;
						if (target.isLinked()) {
							eff += 1 + Math.max(0, ...game.filterPlayer(current => current !== target && current.isLinked()).map(current => (jlsgAi.aiAttitude(player, current) < 0 ? 1 : -1)));
						}
						if (target.isTurnedOver()) {
							eff += 1;
						}
						return eff * jlsgAi.aiAttitude(player, target);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (target.isLinked()) {
				await target.link();
			}
			if (target.isTurnedOver()) {
				await target.turnOver();
			}
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_bibu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseJieshuBegin" },
		filter(event, player) {
			return event.player != player;
		},
		async cost(event, trigger, player) {
			if (player.countCards("h") > player.getHp()) {
				event.result = await player
					.chooseCardTarget({
						prompt: get.prompt(event.skill),
						prompt2: "将一张手牌交给一名其他角色",
						position: "h",
						ai1: get.unuseful3,
						filterTarget(card, player, target) {
							const [cardx] = ui.selected.cards;
							if (!cardx) {
								return false;
							}
							return lib.filter.canBeGained(cardx, player, target);
						},
						ai2(target) {
							const [cardx] = ui.selected.cards;
							if (!cardx) {
								return 0;
							}
							return get.value(cardx, target) * get.attitude2(target);
						},
					})
					.forResult();
			} else {
				event.result = await player
					.chooseBool({
						prompt: `${get.translation(event.skill)}：是否摸一张牌？`,
						ai(event, player) {
							return get.effect(player, { name: "draw" }, player, player) > 0;
						},
					})
					.forResult();
			}
		},
		async content(event, trigger, player) {
			if (!event.targets?.length || !event.cards?.length) {
				await player.draw({ num: 1 });
			} else {
				await player.give(event.cards, event.targets[0]);
			}
		},
		ai: {
			threaten: 1.2,
			order: 2,
			result: {
				target: 1,
			},
		},
	},
	jlsg_duanlan: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return game.hasPlayer(function (current) {
				return current != player && current.hasDiscardableCards(player, "hej");
			});
		},
		async content(event, trigger, player) {
			const targets = game.filterPlayer(current => current != player).sortBySeat();
			const info = [`断缆</br></br><div class="center text">选择并弃置1至3张牌</div>`];
			for (const target of targets) {
				if (target.hasDiscardableCards(player, "hej")) {
					info.push('<div class="center text">' + get.translation(target) + "</div>");
				}
				const hs = target.getDiscardableCards(player, "h");
				if (hs.length) {
					info.push('<div class="center text">手牌区</div>');
					if (target.isUnderControl() || player.hasSkillTag("viewHandcard", null, target)) {
						info.push(hs);
					} else {
						info.push([hs, "blank"]);
					}
				}
				const es = target.getDiscardableCards(player, "e");
				if (es.length) {
					info.push('<div class="center text">装备区</div>');
					info.push(es);
				}
				const js = target.getDiscardableCards(player, "j");
				if (js.length) {
					info.push('<div class="center text">判定区</div>');
					info.push(js);
				}
			}
			let result = await player
				.chooseButton({
					createDialog: info,
					selectButton: [1, 3],
					filterButton({ link }, player) {
						return lib.filter.canBeDiscarded(link, player, get.owner(link));
					},
					ai({ link }) {
						const { player, maxNumCards } = get.event();
						const owner = get.owner(link),
							position = get.position(link),
							maxNum = maxNumCards.length ? maxNumCards[0].number : 0,
							dngr = player.getHp() < 2 && !player.hasCards("hs", card => card.name == "tao" || card.name == "jiu");
						const att = get.attitude(player, owner);
						let number = get.number(link);
						if (!isFinite(number)) {
							return 0;
						}
						let num = 0;
						for (const { linkx } of ui.selected.buttons) {
							if (["e", "j"].includes(get.position(linkx))) {
								let numberx = get.number(linkx);
								if (!isFinite(numberx)) {
									continue;
								}
								num += numberx;
							} else {
								num += 7;
							}
						}
						if (att > 0) {
							if (position == "j") {
								if (number < maxNum - num) {
									return 100 - number;
								} else if (!dngr) {
									return 80 - number;
								}
							}
						}
						if (att < 0) {
							if (position == "j") {
								return 0;
							} else if (position == "e") {
								if (link.number < maxNum - num) {
									return 60 - number;
								} else if (!dngr) {
									return 40 - number;
								}
							} else if (7 < maxNum - num) {
								if (!dngr) {
									return 1;
								}
							}
						}
						return 0;
					},
					forced: true,
					maxNumCards: (function () {
						const hs = player.getDiscardableCards(player, "he", card => get.value(card) < 9);
						return hs.reduce((list, card) => {
							if (!list.length || card.number > list[0].number) {
								return [card];
							} else if (card.number == list[0].number) {
								list.add(card);
							}
							return list;
						}, []);
					})(),
				})
				.forResult();
			if (!result?.bool || !result.links?.length) {
				return;
			}
			const lose_list = new Map();
			let num = 0;
			for (const link of result.links) {
				const owner = get.owner(link);
				let info = lose_list.get(owner) || [];
				info.add(link);
				lose_list.set(owner, info);
				num += get.number(link, owner);
			}
			await game.loseAsync({ lose_list: Array.from(lose_list.entries()) }).setContent("discardMultiple");
			result = await player
				.chooseToDiscard({
					prompt: `断缆：弃置一张点数大于${num}的牌，或失去1点体力`,
					position: "he",
					filterCard(card) {
						return card.number > get.event().num;
					},
					ai(card) {
						return 9 - get.value(card);
					},
					num,
				})
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				await player.loseHp(1);
			}
		},
		ai: {
			order: 7,
			result: {
				player(player) {
					if (
						player.hp > 2 ||
						player.hasCards("h", function (card) {
							return card.number > 10;
						})
					) {
						return game.hasPlayer(function (current) {
							if (get.attitude(player, current) > 0) {
								return current.countCards("j");
							} else if (get.attitude(player, current) < 0) {
								return current.countCards("he");
							}
						})
							? 1
							: 0;
					}
					let dngr =
						player.hp < 2 &&
						!player.hasCards("hs", function (card) {
							return card.name == "tao" || card.name == "jiu";
						});
					let js = [],
						es = [],
						minNum1 = Infinity,
						minNum2 = Infinity;
					game.countPlayer(function (current) {
						if (get.attitude(player, current) > 0) {
							js = js.concat(current.getCards("j"));
						} else if (get.attitude(player, current) < 0) {
							es = es.concat(current.getCards("e"));
						}
					});
					for (let i = 0; i < js.length; i++) {
						minNum1 = Math.min(minNum1, js[i].number);
					}
					if (js.length) {
						if (
							player.hasCard(function (card) {
								return card.number > minNum1 && get.value(card) < 9;
							}, "he")
						) {
							return 1;
						}
						if (!dngr) {
							if (js.length > 1) {
								return 1;
							}
							return game.hasPlayer(function (current) {
								return current.countCards("he");
							})
								? 1
								: 0;
						}
						return 0;
					}
					for (let i = 0; i < es.length; i++) {
						minNum2 = Math.min(minNum2, es[i].number);
					}
					if (es.length) {
						if (
							player.hasCards("he", function (card) {
								return card.number > minNum2 && get.value(card) < 9;
							})
						) {
							return 1;
						}
						if (!dngr) {
							if (es.length > 1) {
								return 1;
							}
						}
						return 0;
					}
					return 0;
				},
			},
		},
	},
	jlsg_yaoming: {
		audio: "ext:极略/audio/skill:4",
		logAudio: index => `ext:极略/audio/skill/jlsg_yaoming${index}`,
		trigger: {
			player: ["useCard", "respond"],
		},
		filter(event, player) {
			if (!player.isPhaseUsing(true)) {
				return false;
			}
			const phaseUse = event.getParent("phaseUse"),
				suit = get.suit(event.card);
			const check = function (evt) {
				if (evt === event || evt.getParent("phaseUse") !== phaseUse) {
					return false;
				}
				return get.suit(evt.card) === suit;
			};
			if (player.hasHistory("useCard", check) || player.hasHistory("respond", check)) {
				return false;
			}
			const num = player.getStorage("jlsg_yaoming_mark", []).length;
			if (num == 1) {
				return true;
			} else if (num == 2) {
				return game.hasPlayer(current => current != player && current.hasDiscardableCards(player, "he"));
			} else if (num == 3) {
				return player.canMoveCard(true);
			} else if (num == 4) {
				return game.hasPlayer(current => current != player);
			}
			return false;
		},
		async cost(event, trigger, player) {
			const num = player.getStorage("jlsg_yaoming_mark", []).length;
			let next;
			if (num == 1) {
				next = player.chooseBool({
					prompt: `${get.translation(event.skill)}：是否摸一张牌？`,
					ai(event, player) {
						return get.effect(player, { name: "draw" }, player, player) > 0;
					},
				});
			} else if (num == 2) {
				next = player.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "弃置一名其他角色一张牌",
					filterTarget(card, player, target) {
						return target != player && target.hasDiscardableCards(player, "he");
					},
					ai(target) {
						const player = get.player();
						return lib.jlsg.ai.aiCardsValue(target.getCards("hej"), player) / 3 + lib.jlsg.ai.aiTargetScore(player, target, "disrupt") * 0.2;
					},
				});
			} else if (num == 3) {
				next = player.chooseBool({
					prompt: `${get.translation(event.skill)}：是否移动场上一张牌？`,
					ai(event, player) {
						return player.canMoveCard(true);
					},
				});
			} else if (num == 4) {
				next = player.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "对一名其他角色造成1点伤害",
					filterTarget(card, player, target) {
						return target != player;
					},
					ai(target) {
						return lib.jlsg.ai.aiDamageScore(get.player(), target);
					},
				});
			}
			event.result = await next.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			const num = player.getStorage("jlsg_yaoming_mark", []).length;
			player.logSkill(event.name, null, null, null, [num]);
			if (num == 1) {
				await player.draw({ num: 1 });
			} else if (num == 2) {
				player.line(event.targets);
				await player.discardPlayerCard({
					target: event.targets[0],
					position: "he",
					forced: true,
				});
			} else if (num == 3) {
				await player.moveCard({ forced: true });
			} else if (num == 4) {
				player.line(event.targets);
				await event.targets[0].damage({ num: 1 });
			}
		},
		group: "jlsg_yaoming_record",
		subSkill: {
			record: {
				charlotte: true,
				trigger: {
					player: ["useCard", "respond"],
				},
				filter(event, player) {
					if (!player.isPhaseUsing(true)) {
						return false;
					}
					const suit = get.suit(event.card);
					return !player.hasStorage("jlsg_yaoming_mark", suit);
				},
				silent: true,
				firstDo: true,
				async content(event, trigger, player) {
					player.addTempSkill("jlsg_yaoming_mark", ["phaseBeginStart", "phaseUseAfter", "phaseAfter"]);
					player.markAuto("jlsg_yaoming_mark", [get.suit(trigger.card)]);
				},
			},
			mark: {
				charlotte: true,
				onremove: true,
				intro: {
					markcount(storage) {
						return storage.length;
					},
					content(storage) {
						let str = "使用过的花色：";
						if (storage.length) {
							str += get.translation(storage);
						} else {
							str += "无";
						}
						return str;
					},
				},
			},
		},
	},
	jlsg_kuangfu: {
		audio: "ext:极略/audio/skill:1",
		trigger: { source: "damageEnd" },
		filter(event) {
			if (event._notrigger.includes(event.player)) {
				return false;
			}
			return event.card && event.card.name == "sha" && event.player.countCards("e");
		},
		direct: true,
		async content(event, trigger, player) {
			await player.gainPlayerCard({
				target: trigger.player,
				position: "e",
				prompt: get.prompt(event.name, trigger.player),
				logSkill: [event.name, trigger.player],
			});
		},
	},
	jlsg_zhoufu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseBegin" },
		filter(event, player) {
			return player.hasDiscardableCards(player, "h") && event.player != player;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt2(event.skill, trigger.player),
					position: "h",
					ai(card) {
						const { att } = get.event();
						return att > 0 ? 0 : 6 - get.useful(card);
					},
					logSkill: [event.skill, [trigger.player]],
					chooseonly: true,
					att: get.attitude(player, trigger.player),
				})
				.forResult();
		},
		popup: false,
		logTarget: "player",
		async content(event, trigger, player) {
			await player.discard(event.cards);
			const [target] = event.targets;
			await target.judge({
				judge(card) {
					if (get.color(card) == "black") {
						return -1;
					}
					return 1;
				},
				judge2(result) {
					return result.bool;
				},
				async callback(event, trigger, player) {
					const {
						targets: [target],
					} = event.getParent(2);
					if (event.judgeResult.suit === "spade") {
						target.addTempSkill("baiban");
					} else if (event.judgeResult.suit === "club") {
						await target.chooseToDiscard({ selectCard: [2, 2], forced: true });
					}
				},
			});
		},
		ai: {
			threaten(player, target) {
				if (player.getStat().skill.jlsg_zhoufu > 0 && target == _status.currentPhase) {
					return 2;
				}
				return 1.2;
			},
			expose: 0.2,
		},
	},
	jlsg_yingbing: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		trigger: { global: "judgeEnd" },
		filter(event, player) {
			if (!event.result) {
				return false;
			}
			if (!event.result.card) {
				return false;
			}
			return get.color(event.result.card) == "black" && event.player != player;
		},
		check(event, player) {
			return get.attitude(player, event.player) < 0;
		},
		logTarget: "player",
		async content(event, trigger, player) {
			await player.useCard({
				card: { name: "sha" },
				targets: [trigger.player],
				addCount: false,
			});
		},
	},
	jlsg_danqi: {
		unique: true,
		juexingji: true,
		derivation: ["jlsg_tuodao"],
		audio: "danji",
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.countCards("h") > player.hp;
		},
		forced: true,
		skillAnimation: true,
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			await player.loseMaxHp(1);
			await player.recover(2);
			await player.addSkills("jlsg_tuodao");
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			effect: {
				target(card, player, target) {
					if (get.tag(card, "damage") && target.countCards("h") >= target.hp && target.hp > 1 && target.getDamagedHp() < 3) {
						return [1, 1];
					}
				},
			},
		},
	},
	jlsg_tuodao: {
		audio: "ext:极略/audio/skill:1",
		trigger: { target: "shaMiss" },
		filter(event, player) {
			return event.player.inRangeOf(player);
		},
		direct: true,
		async content(event, trigger, player) {
			player.addSkill("jlsg_tuodao_buff");
			await player.chooseToUse({
				prompt: "拖刀：是否对" + get.translation(trigger.player) + "使用一张【杀】？",
				filterCard(card, player) {
					return card.name == "sha";
				},
				filterTarget(card, player, target) {
					return target == get.event().target;
				},
				target: trigger.player,
				logSkill: [event.name, trigger.player],
			});
			player.removeSkill("jlsg_tuodao_buff");
		},
		subSkill: {
			buff: {
				audio: false,
				trigger: { player: "shaBegin" },
				filter(event, player) {
					return event.getParent(2).name == "chooseToUse" && event.getParent(3).name == "jlsg_tuodao";
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.directHit = true;
				},
				ai: {
					unequip: true,
				},
			},
		},
	},
	jlsg_zhuiji: {
		intro: {
			markcount(storage, player) {
				return Array.from((storage || new Map()).keys()).length;
			},
			content(storage, player) {
				const list = Array.from((storage || new Map()).entries());
				return "计算你与其他角色的距离<br>" + list.map(info => `${get.translation(info[0])}:-${info[1]}`).join("<br>");
			},
		},
		mod: {
			globalFrom(from, to, distance) {
				const map = from.getStorage("jlsg_zhuiji", new Map());
				let info = map.get(to) || 0;
				return distance - info;
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			source: "damageSource",
		},
		filter(event, player) {
			return event.player != player;
		},
		logTarget: "player",
		forced: true,
		async content(event, trigger, player) {
			const target = trigger.player;
			const map = player.getStorage(event.name, new Map());
			let info = map.get(target) || 0;
			info++;
			map.set(target, info);
			player.setStorage(event.name, map, true);
		},
	},
	jlsg_xionglie: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "useCardToPlayered" },
		filter(event, target) {
			return event.isFirstTarget && event.card.name == "sha";
		},
		async cost(event, trigger, player) {
			event.effect = 0;
			for (const p of trigger.targets) {
				if (trigger.excluded.includes(p)) {
					continue;
				}
				event.effect += get.effect(p, trigger.card, player, player);
			}
			if (game.hasPlayer(p => p != player && get.distance(player, p) > 1)) {
				const result = await player
					.chooseControlList({
						prompt: get.prompt(event.skill),
						list: ["此【杀】不可被【闪】响应", "此【杀】伤害+1"],
						ai(event, player) {
							const target = event.targets?.[0] || get.event().getParent().targets?.[0];
							return !target || target.countCards("h", "shan") > 0 || lib.jlsg.ai.aiLethal(target, event.effect + 1) ? 0 : 1;
						},
					})
					.forResult();
				event.result = {
					bool: result?.control && result.control != "cancel2",
					cost_data: { index: result?.index },
				};
			} else {
				event.result = await player
					.chooseBool({
						prompt: `###${get.prompt(event.skill)}###令此【杀】不可被【闪】响应且伤害+1`,
						ai(event, player) {
							const target = event.targets?.[0] || get.event().getParent().targets?.[0];
							return !target || target.countCards("h", "shan") > 0 || lib.jlsg.ai.aiLethal(target, event.effect + 1) ? true : false;
						},
					})
					.forResult();
			}
		},
		async content(event, trigger, player) {
			const { index } = event.cost_data || {};
			let crit = [false, false];
			if (isFinite(index)) {
				crit[index] = true;
			} else {
				crit = [true, true];
			}
			if (crit[0]) {
				game.log(trigger.card, "不可被【闪】响应");
				trigger.directHit.addArray(game.players);
			}
			if (crit[1]) {
				game.log(trigger.card, "伤害+1");
				trigger.getParent().baseDamage++;
			}
		},
		ai: {
			directHit_ai: true,
			skillTagFilter(player, tag, arg) {
				if (arg.card.name !== "sha") {
					return false;
				}
			},
		},
	},
	jlsg_chenqing: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "dying" },
		usable: 1,
		filter(event, player) {
			return event.player.hp <= 0;
		},
		async cost(event, trigger, player) {
			const num = player.getAllHistory("useSkill", evt => evt.skill == event.skill).length;
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: `选择一名角色令其摸4张牌并弃置${num}张牌，若其以此法弃置的牌花色各不相同，则视为该其对${get.translation(trigger.player)}使用一张【桃】`,
					filterTarget(card, player, target) {
						return target != get.event().dying;
					},
					ai(target) {
						const { player, num, dying } = get.event();
						let { att1 } = get.event(),
							att2 = get.attitude(target, dying),
							att3 = get.attitude(player, target);
						if (num == 0 || num == 1) {
							att1 *= 2.5;
							att2 = 0;
						} else if (num == 2 || num == 3) {
							att2 *= Math.sign(att2) == Math.sign(att1) ? 0.5 : -0.5;
							att3 *= 1.2;
						} else if (num == 4) {
							att2 *= get.sgn(att2) == get.sgn(att1) ? 0.5 : -0.5;
							att3 *= 1.5;
							let buff = Math.min(0.5, target.countCards("he") * 0.1);
							if (att2 > 0) {
								buff *= 1.2;
							}
							att3 *= 1 + buff;
						} else if (num == 5) {
							att1 = att2 = 0;
							if (target.countCards("he") == 0) {
								att3 = 0;
							} else if (target.countCards("he") <= 1) {
								att3 = -att3;
							}
							att3 += target.countCards("he") >= 4 ? 0.3 : 0;
							if (target.countCards("he") == 2) {
								att3 = -0.4 * att3;
							}
							att3 *= Math.min(1, 0.1 * target.countCards("he"));
						} else {
							att1 = att2 = 0;
							att3 = -att3;
							if (target.countCards("he") + 4 < get.event().discardNum) {
								att3 *= target.countCards("he") / (get.event().discardNum - 4);
							}
						}
						return att1 + att2 + att3;
					},
					num,
					att1: get.attitude(player, trigger.player),
					dying: trigger.player,
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			await target.draw(4);
			const num = player.getAllHistory("useSkill", evt => evt.skill == event.name).length - 1;
			let achieve = num == 0;
			if (num != 0 && target.hasDiscardableCards(target, "he")) {
				const result = await target
					.chooseToDiscard({
						prompt2: `若弃置的牌花色各不相同，你视为对${get.translation(trigger.player)}使用一张【桃】`,
						position: "he",
						selectCard: num,
						ai(card) {
							const { num, att, hastao } = get.event(),
								suit = get.suit(card),
								cards = ui.selected.cards;
							if (!hastao && att > 0) {
								if (cards.some(cardx => get.suit(cardx) == suit)) {
									return -4 - get.value(card);
								}
							} else if (att < 0 && cards.length + 1 == num) {
								if (cards.some(cardx => get.suit(cardx) == suit)) {
									return -get.value(card);
								}
								return -10 - get.value(card);
							}
							return -get.value(card);
						},
						forced: true,
						num,
						att: get.attitude(target, trigger.player),
						hastao: target.hasCards("he", card => card.name == "tao"),
					})
					.forResult();
				if (result?.bool && result.cards?.length) {
					let suits = result.cards.map(card => get.suit(card)).unique();
					if (suits.length == result.cards.length) {
						achieve = true;
					}
				}
			}
			const tao = get.autoViewAs({ name: "tao", isCard: true }, []);
			if (achieve && lib.filter.targetEnabled2(tao, target, trigger.player)) {
				await target.useCard({
					card: tao,
					cards: [],
					targets: [trigger.player],
				});
			}
		},
		ai: {
			expose: 0.2,
			threaten: 1,
		},
	},
	jlsg_mozhi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseJieshuBegin" },
		filter(event, player) {
			return (
				event.player.getHistory("useCard", function (evt) {
					return ["basic", "trick"].includes(get.type(evt.card));
				}).length > 0 && player.countCards("hs") > 0
			);
		},
		direct: true,
		async content(event, trigger, player) {
			const card = trigger.player
				.getHistory("useCard", function (evt) {
					return ["basic", "trick"].includes(get.type(evt.card));
				})
				.pop().card;
			if (card.name === "jiu") {
				return;
			}
			const viewAs = { name: card.name, nature: card.nature };
			if (player.hasUseTarget(get.autoViewAs(viewAs, "unsure"))) {
				game.broadcastAll(function (viewAs) {
					lib.skill.jlsg_mozhi_backup.viewAs = viewAs;
				}, viewAs);
				const next = player.chooseToUse({
					openskilldialog: `###${get.prompt(event.name)}###将一张手牌当${get.translation(card)}使用`,
					norestore: true,
					custom: {
						add: {},
						replace: { window() {} },
					},
					_backupevent: "jlsg_mozhi_backup",
					logSkill: event.name,
				});
				next.backup("jlsg_mozhi_backup");
				await next;
			}
		},
		subSkill: {
			backup: {
				position: "hs",
				selectCard: 1,
				filterCard(card) {
					return get.itemtype(card) == "card";
				},
				popname: true,
				log: false,
			},
		},
	},
	jlsg_hemeng: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		usable(skill, player) {
			return player.getStorage(skill, 0);
		},
		filter(event, player) {
			return player.countCards("h");
		},
		filterTarget(card, player, target) {
			return player != target;
		},
		async content(event, trigger, player) {
			let storage = player.getStorage(event.name, 0);
			player.setStorage(event.name, --storage, true);
			if (player.hasCards("h")) {
				await event.target.viewHandcards(player);
			}
			if (player.hasGainableCards(event.target, "h")) {
				await event.target.gainPlayerCard({
					target: player,
					position: "h",
					visible: true,
					forced: true,
				});
			}
			if (event.target.hasCards("h")) {
				await player.viewHandcards(event.target);
			}
			if (event.target.hasGainableCards(player, "h")) {
				await player.gainPlayerCard({
					target: event.target,
					position: "h",
					visible: true,
					forced: true,
				});
			}
		},
		group: ["jlsg_hemeng_usable"],
		subSkill: {
			usable: {
				charlotte: true,
				trigger: { player: "phaseUseBegin" },
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					player.setStorage("jlsg_hemeng", player.getDamagedHp() + 1, true);
				},
			},
		},
		ai: {
			order: 6,
			result: {
				player(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return target ? jlsgAi.aiCardsValue(player.getCards("h"), player) - jlsgAi.aiCardsValue(target.getCards("h"), player) : 0.5;
				},
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiCardsValue(target.getCards("h"), player) - jlsgAi.aiCardsValue(player.getCards("h"), player);
				},
			},
		},
	},
	jlsg_sujian: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "gainAfter",
			global: "loseAsyncAfter",
		},
		getIndex(event, player) {
			return game.filterPlayer2(current => current != player && event.getl(current)?.cards2?.length).sortBySeat();
		},
		filter(event, player, name, target) {
			const gain = event.getg(player);
			if (!gain.length) {
				return false;
			}
			const lose = event.getl(target)?.cards2 || [];
			if (!lose.some(card => gain.includes(card))) {
				return false;
			}
			return game.hasPlayer(current => current != player && player.hasDiscardableCards(current, "he") && current.hasDiscardableCards(player, "he"));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "选择一名其他角色，其弃置你一张牌，然后你弃置其一张牌",
					filterTarget(card, player, target) {
						return target != player && player.hasDiscardableCards(target, "he") && target.hasDiscardableCards(player, "he");
					},
					ai(target) {
						const player = get.player(),
							card = { name: "guohe_copy2" };
						return get.effect(player, card, target, player) + get.effect(target, card, player, player) - 1 + lib.jlsg.ai.aiTargetScore(player, target, "disrupt") * 0.2;
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (player.hasDiscardableCards(target, "he")) {
				await target.discardPlayerCard({
					target: player,
					position: "he",
					forced: true,
				});
			}
			if (target.hasDiscardableCards(player, "he")) {
				await player.discardPlayerCard({
					target,
					position: "he",
					forced: true,
				});
			}
		},
	},
	jlsg_yexi: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "phaseJieshuBegin" },
		filter(event, player) {
			return player.hasDiscardableCards(player, "h");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCardTarget({
					prompt: get.prompt(event.skill),
					prompt2: "弃置一张手牌并指定一名其他角色，然后其选择一项:1.使用黑色【杀】时无视防具。2.使用红色【杀】时无视距离。该角色在其下个出牌阶段中获得此效果。",
					position: "h",
					filterCard: lib.filter.cardDiscardable,
					ai1(card) {
						const { check } = get.event();
						if (!check) {
							return 0;
						}
						return 6 - get.useful(card);
					},
					filterTarget: lib.filter.notMe,
					ai2(target) {
						const { check } = get.event();
						if (!check || !ui.selected.cards.length) {
							return 0;
						}
						return target.getUseValue("sha", false) * get.sgnAttitude(player, target);
					},
					check: (function () {
						if (player.hp < 3 || player.countCards("h") < 2) {
							return false;
						}
						return game.hasPlayer(current => current != player && get.attitude(player, current) > 1);
					})(),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			await player.discard(event.cards);
			const result = await target
				.chooseControlList({
					prompt: `${get.translation(player)}对你发动了“${get.translation(event.name)}”，请选择一项`,
					list: ["使用黑色【杀】时无视防具", "使用红色【杀】时无视距离"],
					ai(event, player) {
						const sha = player.getCards("hs", card => get.name(card) == "sha");
						const red = sha.filter(card => get.color(card) == "red").length,
							black = sha.filter(card => get.color(card) == "black").length;
						return red > black ? 1 : 0;
					},
					forced: true,
				})
				.forResult();
			if (result?.control && result.control != "cancel2") {
				const color = result.index == 0 ? "black" : "red";
				target.setStorage("jlsg_yexi_effect", color, true);
				target.addSkill("jlsg_yexi_effect");
			}
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: "夜",
				intro: {
					name: "夜袭",
					content(color, player) {
						let map = {
							black: "使用黑色【杀】时无视防具",
							red: "使用红色【杀】时无视距离",
						};
						return `下个出牌阶段开始获得效果直到回合结束：${map[color]}`;
					},
				},
				trigger: { player: "phaseUseBegin" },
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					player.setStorage("jlsg_yexi_effect2", player.getStorage(event.name, "red"), true);
					player.addTempSkill("jlsg_yexi_effect2");
					player.removeSkill(event.name);
				},
			},
			effect2: {
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: "夜",
				intro: {
					name: "夜袭",
					content(color, player) {
						let map = {
							black: "使用黑色【杀】时无视防具",
							red: "使用红色【杀】时无视距离",
						};
						return map[color];
					},
				},
				mod: {
					targetInRange(card, player) {
						if (player.getStorage("jlsg_yexi_effect2", null) == "red" && card.name == "sha" && get.color(card) == "red") {
							return true;
						}
					},
				},
				trigger: { player: "shaBefore" },
				forced: true,
				popup: false,
				filter(event, player) {
					return player.getStorage("jlsg_yexi_effect2", null) == "black" && event.card && get.color(event.card) == "black";
				},
				async content(event, trigger, player) {
					player.addTempSkill("unequip", "shaAfter");
				},
			},
		},
	},
	jlsg_kuangyan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["damageBegin3", "damageBegin4"] },
		filter(event, player, name) {
			if (name == "damageBegin3") {
				return !game.hasNature(event) && event.num == 1;
			}
			return event.num > 1;
		},
		forced: true,
		async content(event, trigger, player) {
			if (event.triggername == "damageBegin3") {
				trigger.cancel();
			} else {
				trigger.num++;
			}
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (get.tag(card, "damage")) {
						if (!card?.hasNature?.()) {
							if (card.name == "sha" && (!player.hasSkill("jiu") || !player.hasSkill("reluoyi") || !player.hasSkill("luoyi"))) {
								return 0.1;
							}
							return 0.2;
						} else if (get.tag(card, "damage") > 1 && get.type(card) != "delay") {
							return [1, -2];
						} else if (card.name == "sha" && (player.hasSkill("jiu") || player.hasSkill("reluoyi") || player.hasSkill("luoyi"))) {
							return [1, -2];
						}
					}
				},
			},
		},
	},
	jlsg_chaochen: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		enable: "phaseUse",
		filterCard: true,
		selectCard: [1, Infinity],
		filterTarget(card, player, target) {
			return player != target;
		},
		check(card) {
			if (ui.selected.cards.length == 0) {
				return 4 - get.value(card);
			}
			return 0;
		},
		discard: false,
		lose: false,
		async content(event, trigger, player) {
			await player.give(event.cards, event.target);
			event.target.addTempSkill("jlsg_chaochen_effect", { player: "phaseAfter" });
			event.target.markAuto("jlsg_chaochen_effect", [player]);
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: "朝",
				intro: {
					content: "回合开始时，若手牌数大于体力值，受到$造成的1点伤害",
				},
				audio: "jlsg_chaochen",
				trigger: { player: "phaseZhunbeiBegin" },
				filter(event, player) {
					return player.countCards("h") > player.hp;
				},
				silent: true,
				async content(event, trigger, player) {
					const targets = player.getStorage(event.name, []).sortBySeat();
					while (targets.length) {
						const target = targets.shift();
						if (target?.isIn() && player.isIn()) {
							target.logSkill(event.name, player);
							await player.damage({ num: 1, source: target });
						}
					}
				},
			},
		},
		ai: {
			order: 0.5,
			result: {
				player: -1,
				target(player, target) {
					const th = target.countCards("h");
					if (th + 1 > target.hp) {
						return -1;
					}
					return 0;
				},
			},
		},
	},
	jlsg_quanzheng: {
		audio: "ext:极略/audio/skill:1",
		trigger: { target: "useCardToTargeted" },
		filter(event, player) {
			if (event.player == player) {
				return false;
			} else if (get.type(event.card) != "trick" && event.card.name != "sha") {
				return false;
			}
			return event.player.countCards("h") > player.countCards("h") || event.player.countCards("e") > player.countCards("e");
		},
		frequent: "check",
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			await player.draw({ num: 1 });
		},
		ai: {
			effect: {
				target_use(card, player, target) {
					if (player == target) {
						return;
					} else if (card.name != "sha" && get.type(card, player) != "trick") {
						return;
					}
					const cards = card?.cards || [card];
					const phs = player.countCards("h", cardx => !cards.includes(cardx)),
						pes = player.countCards("e", cardx => !cards.includes(cardx)),
						ths = target.countCards("h"),
						tes = target.countCards("e");
					if (phs > ths || pes > tes) {
						return [1, 1];
					}
				},
			},
		},
	},
	jlsg_shejian: {
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		filter(event, player) {
			return !player.hasCards("e", card => get.subtype(card) == "equip2") && game.hasPlayer(current => player != current && current.countDiscardableCards(player, "he") && !player.hasStorage("jlsg_shejian_used", current));
		},
		filterTarget(card, player, target) {
			return player != target && target.countDiscardableCards(player, "he") && !player.hasStorage("jlsg_shejian_used", target);
		},
		async content(event, trigger, player) {
			player.addTempSkill("jlsg_shejian_used", "phaseUseEnd");
			player.markAuto("jlsg_shejian_used", event.targets);
			const [target] = event.targets;
			await player.discardPlayerCard("he", target, true);
			const result = await target
				.chooseBool("是否对" + get.translation(player) + "使用一张【杀】？")
				.set("ai", (event, player) => {
					return get.effect(event.player, { name: "sha" }, player, player) + 3;
				})
				.forResult();
			if (result?.bool) {
				await target.useCard({ name: "sha" }, player, false);
			}
		},
		subSkill: {
			used: {
				charlotte: true,
				onremove: true,
			},
		},
		ai: {
			order: 9,
			result: {
				player(player, target) {
					if (player.hp <= 2) {
						return -2;
					}
					if (!player.countCards("h", "shan")) {
						return -1;
					}
					return -0.5;
				},
				target: -1,
			},
		},
	},
	jlsg_kuangao: {
		audio: "ext:极略/audio/skill:2",
		trigger: { target: "shaAfter" },
		filter(event, player) {
			if (!event.player?.isIn()) {
				return false;
			}
			return player.countDiscardableCards(player, "he") || event.player.countCards("h") < Math.min(5, event.player.maxHp);
		},
		check(event, player) {
			let phe = player.countCards("he"),
				the = event.player.countCards("he");
			if (the > phe && get.attitude(player, event.player) < 0) {
				return 1;
			}
			if (event.player.countCards("h") < event.player.maxHp && get.attitude(player, event.player) > 0) {
				return 1;
			}
			return 0;
		},
		async cost(event, trigger, player) {
			const target = trigger.player;
			event.target = target;
			const choiceList = [`弃置所有牌，然后${get.translation(target)}弃置所有牌`, `令${get.translation(target)}摸牌至体力上限（至多摸至五张）`],
				list = [];
			if (player.countDiscardableCards(player, "he")) {
				list.push("选项一");
			} else {
				choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
			}
			if (target.countCards("h") < Math.min(5, target.maxHp)) {
				list.push("选项二");
			} else {
				choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
			}
			const result = await player
				.chooseControl(list, "cancel2")
				.set("choiceList", choiceList)
				.set("ai", (event, player) => {
					const { controls } = get.event();
					if (get.attitude(player, event.target) > 0 && controls.includes("选项二")) {
						return 1;
					} else {
						if (!controls.includes("选项一")) {
							return "cancel2";
						}
						const jlsgAi = lib.jlsg.ai,
							att = jlsgAi.aiAttitude(player, event.target);
						const targetHEValue = jlsgAi.aiCardsValue(event.target.getCards("he"), event.target),
							playerHEValue = jlsgAi.aiCardsValue(player.getCards("he"), player);
						return targetHEValue * Math.max(0, -att) - playerHEValue > 1 ? 0 : "cancel2";
					}
				})
				.forResult();
			event.result = {
				bool: result?.control && result.control != "cancel2",
				targets: [target],
				cost_data: result.index,
			};
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cost_data: index,
			} = event;
			if (index == 0) {
				await player.chooseToDiscard(true, player.countCards("he"));
				await target.chooseToDiscard(true, target.countCards("he"));
			} else {
				await target.drawTo(Math.min(5, target.maxHp));
			}
		},
	},
	jlsg_yinbing: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCardToTarget" },
		filter(event, player) {
			if (event.player == player || event.card.name != "sha") {
				return false;
			}
			if (event.target != player) {
				return event.target.inRangeOf(player) && event.target.hasGainableCards(player, "e");
			}
			return player.hasDiscardableCards(player, "he");
		},
		async cost(event, trigger, player) {
			if (trigger.target != player) {
				event.result = await player
					.gainPlayerCard({
						target: trigger.target,
						prompt: get.prompt(event.skill, trigger.target),
						prompt2: `获得其装备区内一张牌，然后将${get.translation(trigger.card)}的目标转移给你`,
						position: "e",
						ai(button) {
							if (!get.event().check) {
								return 0;
							}
							return get.buttonValue(button);
						},
						chooseonly: true,
						check: (function () {
							let teff = get.effect(trigger.target, trigger.card, trigger.player, player),
								peff = get.effect(player, trigger.card, trigger.player, player);
							if (player.hasCards("h", "shan") && teff < 0) {
								return true;
							} else if (player.hp == 1 && trigger.player.hasCards("e", "guanshi")) {
								return false;
							} else if (get.attitude(player, trigger.target) > 0 && ((player.hp >= 2 && teff < 0) || peff >= 0)) {
								return true;
							}
							return false;
						})(),
					})
					.forResult();
				if (event.result?.bool) {
					event.result.targets = [trigger.target];
				}
			} else {
				event.result = await player
					.chooseToDiscard({
						prompt: get.prompt(event.skill),
						prompt2: `弃置一张牌，然后摸${player.getDamagedHp()}张牌`,
						position: "he",
						ai(card) {
							if (!get.event().check) {
								return 0;
							}
							return get.unuseful2(card);
						},
						chooseonly: true,
						check: (function () {
							if (player.hasSkillTag("nogain")) {
								return false;
							}
							return get.effect(player, { name: "draw" }, player, player) > 0 && player.getDamagedHp() > 0;
						})(),
					})
					.forResult();
			}
		},
		async content(event, trigger, player) {
			if (trigger.target != player) {
				await player.gain({ source: trigger.target, cards: event.cards });
				trigger.getParent().targets.remove(trigger.target);
				trigger.getParent().triggeredTargets2.remove(trigger.target);
				trigger.getParent().targets.push(player);
				trigger.untrigger();
				trigger.player.line(player);
				await game.delayx();
			} else {
				await player.discard(event.cards);
				let num = player.getDamagedHp();
				if (num > 0) {
					await player.draw({ num });
				}
			}
		},
	},
	jlsg_fenwei: {
		audio: "ext:极略/audio/skill:1",
		trigger: { source: "damageBegin1" },
		filter(event, player) {
			return event.card && event.card.name == "sha" && event.notLink() && event.player.countCards("h");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.choosePlayerCard({
					target: trigger.player,
					prompt: get.prompt(event.skill, trigger.player),
					prompt2: `你可以展示该角色的一张手牌：若为【桃】或【酒】，则你获得之；若不为基本牌，你弃掉该牌并令此【杀】伤害+1。`,
					position: "h",
					ai(button) {
						const { player, target, att } = get.event();
						if (event.visible || target.isUnderControl(true, player) || player.hasSkillTag("viewHandcard", null, target, true)) {
							if (att < 0) {
								const card = button.link;
								const name = get.name(card);
								return ["tao", "jiu"].includes(name) ? 12 - get.value(card, player) : get.type(card) != "basic" ? 8 - get.value(card, player) : 4 - get.value(card, player);
							}
						}
						return 0;
					},
					att: get.attitude(player, trigger.player),
				})
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			const {
				cards,
				targets: [target],
			} = event;
			await target.showCards(cards, null, true, false);
			const [card] = cards;
			if (["tao", "jiu"].includes(get.name(card))) {
				await player.gain({
					cards,
					source: target,
					animate: "give",
				});
			} else if (get.type(card) != "basic") {
				await target.discard({ cards, discarder: player });
				trigger.num++;
			}
		},
	},
	jlsg_shiyong: {
		trigger: { player: "damageEnd" },
		audio: "ext:极略/audio/skill:1",
		filter(event) {
			if (event.card?.name == "sha") {
				if (get.color(event.card) == "red") {
					return true;
				}
				if (event.getParent(2).jiu == true) {
					return true;
				}
			}
			return false;
		},
		forced: true,
		async content(event, trigger, player) {
			await player.loseMaxHp();
		},
		ai: {
			neg: true,
			effect: {
				target(card, player, target, current) {
					if (card.name == "sha") {
						if (get.color(card) == "red") {
							return [1, -2];
						}
						if (player.hasSkill("jiu")) {
							return [1, -1.5];
						}
					}
				},
			},
		},
	},
	jlsg_angyang: {
		shaRelated: true,
		audio: "ext:极略/audio/skill:1",
		trigger: { global: ["useCardToPlayered", "useCardToTargeted"] },
		filter(event, player) {
			if (event.card.name != "juedou" && (event.card.name != "sha" || get.color(event.card) != "red")) {
				return false;
			}
			return (event.name == "useCardToPlayered" ? event.player : event.target) == player;
		},
		frequent: "check",
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			const target = trigger.name == "useCardToPlayered" ? trigger.target : trigger.player;
			await player.draw({ num: target.hasCards("j") ? 2 : 1 });
		},
		ai: {
			effect: {
				target(card, player, target) {
					if ((card.name == "sha" && get.color(card) == "red") || card.name == "juedou") {
						return [1, 0.6];
					}
				},
				player(card, player, target) {
					if ((card.name == "sha" && get.color(card) == "red") || card.name == "juedou") {
						return [1, 1];
					}
				},
			},
		},
	},
	jlsg_weifeng: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.countCards("h") < player.hp && game.countPlayer(p => player.canCompare(p));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget(card, player, target) {
						return player.canCompare(target);
					},
					ai(target) {
						const player = get.player(),
							jlsgAi = lib.jlsg.ai,
							winRate = jlsgAi.aiCompareWinRate(player, target);
						return jlsgAi.aiAttitude(player, target) < 0 ? winRate * 3 + jlsgAi.aiTargetScore(player, target, "disrupt") * 0.2 : -3;
					},
					num: player.getCards("h").reduce((a, b) => (a < get.number(b) ? get.number(b) : a), 0),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			const result = await player.chooseToCompare(target).forResult();
			if (result?.bool) {
				await player.draw({ num: 2 });
			} else if (!result?.tie) {
				await target.draw({ num: 2 });
			}
		},
	},
	jlsg_xieli: {
		zhuSkill: true,
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "chooseToCompareBegin" },
		filter(event, player) {
			return player.hasZhuSkill("jlsg_xieli") && game.hasPlayer(p => p != player && p.group == "wu");
		},
		check(event, player) {
			return game.hasPlayer(p => p != player && p.group == "wu" && get.attitude(player, p) > 1);
		},
		popup: false,
		content: [
			async (event, trigger, player) => {
				event.targets = game.filterPlayer(p => p != player && p.group == "wu").sortBySeat();
				event.position = trigger.position;
				event.filterCard = trigger.filterCard || lib.filter.all;
				player.logSkill(event.name, event.targets);
			},
			async (event, trigger, player) => {
				const { targets } = event;
				const map = await game.chooseAnyOL(targets, get.info(event.name).chooseCard, [event, trigger, player]).forResult();
				const info = Array.from(map.entries());
				event._result = info.map(([target, result]) => {
					result.jlsg_xieli_source = target;
					return result;
				});
			},
			async (event, trigger, player, result) => {
				if (!result?.length) {
					event.finish();
					return;
				}
				const { targets } = event,
					cards = [],
					lose_list = [];
				for (const target of targets) {
					const i = result.findIndex(resultx => resultx.jlsg_xieli_source == target);
					if (!result[i]?.bool) {
						continue;
					}
					game.log(target, "选择了助力");
					if (!event.fixedResult?.[target.playerid]) {
						if (result[i].skill && lib.skill[result[i].skill]?.onCompare) {
							target.logSkill(result[i].skill);
							result[i].cards = lib.skill[result[i].skill].onCompare(target);
						} else {
							lose_list.push([target, result[i].cards]);
						}
						cards.push(result[i].cards[0]);
					} else {
						cards.push(event.fixedResult[target.playerid]);
						lose_list.push([target, [event.fixedResult[target.playerid]]]);
					}
					target.$throw(result[i].cards);
				}
				if (lose_list.length) {
					await game
						.loseAsync({
							lose_list: lose_list,
						})
						.setContent("chooseToCompareLose");
				}
				event.cards = cards;
			},
			async (event, trigger, player) => {
				const { cards } = event;
				if (!cards.length) {
					event.finish();
					return;
				}
				return player
					.chooseButton({
						createDialog: [`${get.translation(event.name)}：请选择一张作为你的拼点牌`, cards],
						ai({ link }) {
							const { player, small } = get.event();
							if (small) {
								return 14 - get.number(link, player);
							}
							return get.number(link, player);
						},
						small: trigger.small,
						forced: true,
					})
					.forResult();
			},
			async (event, trigger, player, result) => {
				if (result?.bool && result.links?.length) {
					trigger.fixedResult ??= {};
					trigger.fixedResult[player.playerid] = result.links[0];
				}
				const { cards } = event;
				const cardsx = cards.filter(card => card != result?.links?.[0]);
				if (cardsx.length) {
					await game.cardsDiscard(cardsx);
				}
			},
		],
		chooseCard(current, event, trigger, source, eventId) {
			const next = current.chooseCard({
				type: "compare",
				prompt: "是否帮" + get.translation(source) + "打出一张拼点牌？",
				filterCard: trigger.filterCard || lib.filter.all,
				ai(card) {
					const {
						player,
						jlsg_xieli_info: { source, event, trigger },
					} = get.event();
					const targets = event.targets,
						small = trigger.small;
					if (get.attitude(current, source) > 2) {
						if ((small && get.number(card, source) < 5) || get.number(card, source) > 8) {
							return 7 - get.value(card);
						}
					} else if (get.attitude(current, source) < -2 && !targets.some(p => get.attitude(p, source) > 1)) {
						if ((small && get.number(card, source) > 8) || get.number(card, source) < 5) {
							return 7 - get.value(card);
						}
					}
					return 0;
				},
				jlsg_xieli_info: {
					event,
					trigger,
					source,
				},
			});
			return next;
		},
	},
	jlsg_jushou: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "phaseJieshuBegin" },
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (player.isTurnedOver()) {
				return true;
			}
			const foes = game.filterPlayer(p => get.attitude(player, p) < 0 && player.inRangeOf(p)).length;
			return foes > 2 || (foes > 0 && jlsgAi.aiNeedDefend(player) && player.hp <= 1);
		},
		async content(event, trigger, player) {
			const num = game.filterPlayer(p => p != player && player.inRangeOf(p)).length;
			await player.draw({ num: Math.min(5, num + 1) });
			await player.turnOver();
		},
	},
	jlsg_yicong: {
		audio: false,
		inherit: "yicong",
	},
	jlsg_muma: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (_status.currentPhase == player) {
				return false;
			}
			if (player.getEquips(3).length || player.getEquips(4).length) {
				return false;
			}
			return game.hasPlayer2(current => {
				if (current == player) {
					return false;
				}
				const evt = event.getl?.(current);
				return evt?.es?.some(card => ["equip3", "equip4"].includes(get.subtype(card)) && ["o", "d"].includes(get.position(card)));
			});
		},
		forced: true,
		async content(event, trigger, player) {
			const cards = [],
				currents = game.filterPlayer2(current => current != player);
			for (const current of currents) {
				const evt = event.getl?.(current);
				const es = evt?.es?.filter(card => ["equip3", "equip4"].includes(get.subtype(card))) || [];
				cards.addArray(es.filterInD("od"));
			}
			if (cards.length) {
				await player.gain({ cards, animate: "gain2" });
			}
		},
	},
	jlsg_suiji: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseDiscardBegin" },
		filter(event, player) {
			return event.player != player && player.countCards("h");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard({
					prompt: get.prompt(event.skill, trigger.player),
					prompt2: `你可以交给其至少一张手牌，然后其将超出其体力值数量的手牌交给你。`,
					position: "h",
					selectCard: [1, Infinity],
					filterCard(card, player, event) {
						return lib.filter.canBeGained(card, get.event().target, player, event);
					},
					ai(card) {
						const { player, target, att } = get.event();
						const diff = target.countCards("h") - target.getHp();
						if (diff == 0 && ui.selected.cards.length == 0) {
							return att > 3 ? 2 : -1;
						}
						if (diff >= 1) {
							if (ui.selected.cards.length == 0) {
								if (att > 0) {
									return get.value(card, target);
								}
								return lib.jlsg.ai.aiSelfDiscardScore(card, player);
							}
							if (ui.selected.cards.length >= 1) {
								return -1;
							}
						}
						if (diff <= 2 && att > 3 && player.countCards("h") > 3) {
							return 6 - get.value(card);
						}
						return 0;
					},
					target: trigger.player,
					att: get.attitude(player, trigger.player),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.give(event.cards, trigger.player);
			let num = Math.min(trigger.player.countGainableCards(player, "h"), trigger.player.countCards("h") - trigger.player.getHp());
			if (num > 0) {
				await trigger.player.chooseToGive({
					target: player,
					prompt: `交给${get.translation(player)}${get.cnNumber(num)}张手牌`,
					selectCard: [num, num],
					ai(card) {
						const { att } = get.event();
						if (att > 1) {
							if (ui.selected.cards.length == 0 && trigger.player.hp > player.hp) {
								return get.value(card);
							}
						}
						return 20 - get.value(card);
					},
					forced: true,
					att: get.attitude(trigger.player, player),
				});
			}
		},
	},
	jlsg_fengyi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { target: "useCardToTargeted" },
		filter(event, player) {
			return get.type(event.card) == "trick" && event.targets.length == 1;
		},
		frequent: true,
		async content(event, trigger, player) {
			await player.draw({ num: 1 });
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (get.type(card) == "trick") {
						if (card.name == "jiedao") {
							return;
						}
						if (get.tag(card, "multitarget")) {
							return;
						}
						return [0.5, 0.6];
					}
				},
			},
		},
	},
	jlsg_yalv: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["damageEnd", "phaseUseBegin"] },
		async cost(event, trigger, player) {
			event.cards = get.cards(2, true);
			event.result = await player
				.chooseBool({
					createDialog: ["雅虑：是否调换牌堆顶两张牌的顺序？", event.cards, "hidden"],
					ai(event, player) {
						return get.value(event.cards[0]) < get.value(event.cards[1]);
					},
				})
				.forResult();
			if (event.result?.bool) {
				event.result.cards = event.cards;
			}
		},
		async content(event, trigger, player) {
			const { cards } = event;
			await game.cardsGotoOrdering(cards);
			await game.cardsGotoPile(cards, "insert");
			const result = await player
				.chooseBool({
					prompt: `${get.translation(event.name)}：是否摸一张牌？`,
					ai(event, player) {
						return get.effect(player, { name: "draw" }, player, player) > 0;
					},
				})
				.forResult();
			if (result?.bool) {
				await player.draw({ num: 1 });
			}
		},
	},
	jlsg_xiemu: {
		audio: "ext:极略/audio/skill/jlsg_xiemu1.mp3",
		trigger: { global: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.countCards("he");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard({
					prompt: get.prompt(event.skill, trigger.player),
					position: "he",
					ai(card) {
						const { player, firstJudge, target, att } = get.event();
						if (!firstJudge) {
							if (target == player) {
								return get.unuseful3(card);
							}
							return 0;
						}
						const info = get.info(firstJudge);
						let result = {
							card,
							name: card.name,
							number: get.number(card, target),
							suit: get.suit(card, target),
							color: get.color(card, target),
						};
						result.judge = info.judge(result);
						if (result.judge > 0) {
							result.bool = true;
						} else if (result.judge < 0) {
							result.bool = false;
						} else {
							result.bool = null;
						}
						game.checkMod(target, result, "judge", target);
						if (att > 0 && result.bool) {
							return get.unuseful3(card);
						} else if (att < 0 && result.bool == false) {
							return get.unuseful3(card);
						}
						return 0;
					},
					firstJudge: trigger.player.getCards("j", card => {
						const info = get.info(card, trigger.player);
						return !info.noEffect && info.judge;
					})[0],
					target: trigger.player,
					att: get.attitude(player, trigger.player),
				})
				.forResult();
			if (event.result?.bool) {
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			await player.lose(event.cards, ui.cardPile, "insert");
			player.markAuto(event.name, event.targets);
		},
		group: "jlsg_xiemu_effect",
		subSkill: {
			effect: {
				audio: "ext:极略/audio/skill/jlsg_xiemu2.mp3",
				trigger: {
					global: ["phaseJieshuBegin"],
				},
				filter(event, player) {
					return player.hasStorage("jlsg_xiemu", event.player);
				},
				direct: true,
				async content(event, trigger, player) {
					event.target = trigger.player;
					player.unmarkAuto("jlsg_xiemu", [trigger.player]);
					const result = await player
						.chooseBool({
							prompt: get.prompt(event.name, trigger.player),
							prompt2: "令其摸一张牌",
							ai(event, player) {
								return lib.jlsg.ai.aiSupportScore(player, event.target, "draw") > 0;
							},
						})
						.forResult();
					if (result?.bool) {
						await event.target.draw({ num: 1 });
					}
				},
			},
		},
	},
	jlsg_zhejie: {
		audio: "ext:极略/audio/skill:1",
		trigger: { global: "phaseDiscardEnd" },
		filter(event, player) {
			return event.player != player && player.countDiscardableCards(player, "h") > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard(`###${get.prompt(event.skill, trigger.player)}###你弃置一张手牌并令其弃置一张牌，若其弃置牌为装备牌，你可以将之交给另一名角色`)
				.set("ai", card => {
					const player = get.player(),
						target = get.event().getParent().getTrigger().player;
					if (lib.jlsg.ai.aiAttitude(player, target) < 0 && target.countDiscardableCards(target, "he")) {
						return lib.jlsg.ai.aiSelfDiscardScore(card, player);
					}
					return 0;
				})
				.set("logSkill", ["jlsg_zhejie", trigger.player])
				.set("chooseonly", true)
				.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			await player.discard(event.cards);
			if (!trigger.player.isIn() || !trigger.player.countDiscardableCards(trigger.player, "he")) {
				return;
			}
			let result = await trigger.player
				.chooseToDiscard("he", true)
				.set("ai", function (card) {
					let att = get.attitude(get.player(), get.event().target) / 10,
						eff = -get.value(card);
					if (get.type(card) == "equip") {
						eff *= 1 - att;
					}
					return eff;
				})
				.set("target", player)
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				return;
			}
			const cards = result.cards;
			if (get.type(cards[0]) == "equip") {
				if (trigger.player.countDiscardableCards(trigger.player, "he", c => get.type(c) != "equip") && trigger.player.ai.shown < player.ai.shown) {
					let attSum = get.sgnAttitude(trigger.player, player) + get.sgnAttitude(player, trigger.player);
					if (attSum > 0) {
						trigger.player.addExpose(0.1);
					}
					if (attSum < 0) {
						trigger.player.addExpose(-0.1);
					}
				}
				const result = await player
					.chooseTarget("是否令一名角色获得" + get.translation(cards[0]))
					.set("filterTarget", (card, player, target) => target != get.event().preTarget)
					.set("ai", target => {
						return get.sgnAttitude(get.player(), target) * target.getUseValue(get.event().card);
					})
					.set("preTarget", trigger.player)
					.set("card", cards[0])
					.forResult();
				if (result?.bool && result.targets?.length) {
					player.line(result.targets[0]);
					await result.targets[0].gain(cards, "gain2");
				}
			}
		},
		ai: {
			expose: 0.3,
		},
	},
	jlsg_fengya: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "damageBegin3" },
		frequent: "check",
		check(event, player) {
			return player.hp > 1 && get.damageEffect(event.source, player, player, event.nature) > 0 && get.effect(player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			await player.draw();
			if (!trigger.source || !trigger.source.isIn()) {
				return;
			}
			const result = await trigger.source
				.chooseBool(`###${get.prompt(event.name, player)}###是否令其摸一张牌并令此伤害-1？(当前伤害：${trigger.num})`)
				.set("ai", (event, player) => {
					const target = event.player,
						nature = get.event().nature;
					return get.effect(player, { name: "draw" }, target, player) - 0.5 > get.damageEffect(target, player, player, nature);
				})
				.set("nature", trigger.nature)
				.forResult();
			if (result.bool) {
				await trigger.source.draw();
				trigger.num--;
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			effect: {
				target(card, player, target) {
					if (get.attitude(target, player) < 0) {
						return;
					}
					if (get.tag(card, "damage")) {
						return [1, 0.3, 1, 0.9];
					}
				},
			},
		},
	},
	jlsg_yijian: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "phaseUseBefore" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					filterTarget(card, player, target) {
						return player != target;
					},
					ai(target) {
						const { hasTrick, player } = get.event();
						if (get.attitude(player, target) <= 0) {
							return 0;
						}
						let result = Math.max(1, 5 - target.countCards("h"));
						if (player.isHealthy()) {
							if (!hasTrick) {
								if (player.hp >= player.countCards("h")) {
									return player.hasCard(function (card) {
										return get.tag(card, "damage");
									})
										? 0
										: result;
								}
								return player.hasCards("h", card => get.tag(card, "damage") && card.name != "sha") ? 0 : result;
							}
						}
						let compare = target.countCards("h") + 1 >= player.countCards("h");
						if (!hasTrick && player.countCards("h") < player.hp) {
							return compare ? 10 : result;
						} else if (player.hp <= 2 && compare && ((player.countCards("h") >= 2 && player.countCards("h", "sha") <= 1) || player.countCards("h") < 2)) {
							return 10;
						}
						return 0;
					},
					hasTrick: player.hasCards("h", card => ["trick"].includes(get.type(card))),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			trigger.cancel();
			const [target] = event.targets;
			await target.draw({ num: 1 });
			if (target.countCards("h") >= player.countCards("h")) {
				await player.recover(1);
			}
		},
	},
	jlsg_feijun: {
		audio: "ext:极略/audio/skill:2",
		logAudio(event, player) {
			return [`ext:极略/audio/skill/jlsg_feijun${player.countCards("h") >= player.hp ? "1" : "2"}.mp3`];
		},
		trigger: { player: "phaseUseBegin" },
		forced: true,
		async content(event, trigger, player) {
			const storage = player.countCards("h") >= player.hp ? player.getHp() : false;
			player.setStorage("jlsg_feijun_effect", storage, true);
			player.addTempSkill("jlsg_feijun_effect");
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove: true,
				mod: {
					attackRange(player, num) {
						const storage = player.getStorage("jlsg_feijun_effect", 0);
						if (typeof storage === "number") {
							return num + storage;
						}
					},
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + 1;
						}
					},
					cardEnabled(card, player) {
						const storage = player.getStorage("jlsg_feijun_effect", false);
						if (card.name == "sha" && storage === false) {
							return false;
						}
					},
				},
			},
		},
	},
	jlsg_muniu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["equipAfter", "addJudgeAfter", "loseAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player, name, target) {
			if (_status.currentPhase != player) {
				return false;
			}
			const targets = game.filterPlayer(current => {
				return event.getl?.(current)?.es?.length;
			});
			if (event.name == "equip") {
				targets.add(event.player);
			}
			return targets.length;
		},
		direct: true,
		async content(event, trigger, player) {
			const targets = game.filterPlayer(current => {
				return trigger.getl?.(current)?.es?.length;
			});
			if (trigger.name == "equip") {
				targets.add(trigger.player);
			}
			let num = targets.length;
			while (num-- > 0) {
				const result = await player
					.chooseButtonTarget({
						createDialog: [
							`###${get.prompt(event.name)}(剩余发动次数:${num})###选择一名角色并选择一项： 弃置其一张手牌，或令其摸一张牌`,
							[
								[
									[`discard`, "弃牌"],
									[`draw`, "摸牌"],
								],
								"textbutton",
							],
						],
						processAI() {
							const player = get.player();
							const list = game.filterPlayer().map(current => {
								let result = [0, 0];
								if (current.hasDiscardableCards(player, "h")) {
									result[0] = get.effect(current, { name: "guohe_copy", position: "h" }, player, player);
								}
								if (!current.hasSkillTag("nogain")) {
									result[1] = get.effect(current, { name: "draw" }, player, player);
								}
								return [current, result];
							});
							const discard = check(list, 0),
								draw = check(list, 1);
							if (discard[1][0] <= 0 && draw[1][1] <= 0) {
								return { bool: false };
							}
							if (discard[1][0] > draw[1][1]) {
								return {
									bool: true,
									targets: [discard[0]],
									links: ["discard"],
								};
							}
							return {
								bool: true,
								targets: [draw[0]],
								links: ["draw"],
							};
							function check(list, num) {
								return list.reduce((previousInfo, currentInfo) => {
									const num1 = previousInfo[1][num],
										num2 = currentInfo[1][num];
									return num1 > num2 ? previousInfo : currentInfo;
								});
							}
						},
					})
					.forResult();
				if (result?.bool) {
					const {
						targets: [target],
						links: [type],
					} = result;
					player.logSkill(event.name, [target]);
					if (type == "discard") {
						await player.discardPlayerCard({
							target,
							position: "h",
							forced: true,
						});
					} else {
						await target.draw({ num: 1 });
					}
				} else {
					return;
				}
			}
		},
	},
	jlsg_liuma: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		enable: "phaseUse",
		filterCard(card) {
			return get.type(card) == "basic";
		},
		filterTarget(card, player, target) {
			return target != player && target.countCards("e");
		},
		selectTarget: [1, 2],
		async content(event, trigger, player) {
			const result = await event.target
				.chooseCardTarget({
					prompt: "选择一名角色将你的一张装备牌交给该角色，或令" + get.translation(player) + "获得你一张手牌",
					position: "e",
					filterTarget(card, player, target) {
						return player != target;
					},
					ai1(card) {
						return lib.jlsg.ai.aiSelfDiscardScore(card, get.event().target) + get.equipValue(card) * 0.2;
					},
					ai2(target) {
						const player = get.player();
						return lib.jlsg.ai.aiAttitude(player, target) > 0 ? lib.jlsg.ai.aiTargetScore(player, target, "equip") + 1 : -1;
					},
				})
				.forResult();
			if (result?.bool) {
				event.target.line(result.targets, "green");
				await event.target.give(result.cards, result.targets[0], true);
			} else if (event.target.hasGainableCards(player, "h")) {
				await player.gainPlayerCard({
					target: event.target,
					position: "h",
					forced: true,
				});
			}
		},
		ai: {
			order: 8,
			result: {
				player: 1,
				target: -1,
			},
		},
	},
	jlsg_baozheng: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		filter(event, player) {
			return game.hasPlayer(current => {
				return current != player && current.hasCards("h");
			});
		},
		logTarget(event, player) {
			return game
				.filterPlayer(current => {
					return current != player && current.hasCards("h");
				})
				.sortBySeat();
		},
		forced: true,
		async content(event, trigger, player) {
			const targets = event.targets.slice();
			while (targets.length) {
				const target = targets.shift();
				const discardable = target.countDiscardableCards(target, "he") >= 2,
					gainable = target.hasGainableCards(player, "h");
				let result;
				if (!discardable && !gainable) {
					continue;
				} else if (!discardable && gainable) {
					result = { index: 0 };
				} else if (discardable && !gainable) {
					result = { index: 1 };
				} else {
					result = await target
						.chooseControlList({
							prompt: `${get.translation(player)}对你发动了“${get.translation(event.name)}”，请选择一项`,
							list: ["交给其一张手牌", "弃置两张牌并对其造成一点伤害"],
							forced: true,
							ai(event, player) {
								const source = event.player;
								const gain = get.effect(player, { name: "shunshou_copy", position: "h" }, source, player),
									discard = get.effect(player, { name: "guohe_copy", position: "he" }, player, player),
									damage = get.damageEffect(source, player, player);
								if (gain > discard + damage) {
									return 0;
								}
								return 1;
							},
						})
						.forResult();
				}
				if (typeof result?.index === "number") {
					if (result.index == 0) {
						await target.chooseToGive({
							target: player,
							position: "h",
							forced: true,
						});
					} else {
						const { bool } = await target
							.chooseToDiscard({
								prompt2: `弃置两张牌并对${get.translation(player)}造成一点伤害`,
								position: "he",
								selectCard: [2, 2],
								forced: true,
							})
							.forResult();
						if (bool) {
							if (target.ai.shown < player.ai.shown) {
								target.addExpose(0.1);
							}
							await player.damage({
								num: 1,
								source: target,
							});
						}
					}
				}
			}
		},
	},
	jlsg_lingnu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseEnd" },
		filter(event, player) {
			return player.getHistory("damage", evt => evt.num > 0).reduce((sum, evt) => sum + evt.num, 0) > 1;
		},
		forced: true,
		async content(event, trigger, player) {
			await player.loseMaxHp(1);
			const targets = game.filterPlayer(current => current != player).sortBySeat();
			event.targets = targets.slice();
			player.line(targets);
			while (targets.length) {
				const target = targets.shift();
				if (target.hasGainableCards(player, "he")) {
					await player.gainPlayerCard({
						target,
						position: "he",
						forced: true,
					});
				}
			}
		},
	},
	jlsg_zhongyong: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		check(event, player) {
			return (
				(!player.hasJudge("lebu") || !player.hasJudge("bingliang")) &&
				(player.hp >= 2 || player.hasCards("hs", "tao")) &&
				game.hasPlayer(function (cur) {
					return get.attitude(player, cur) < 0;
				})
			);
		},
		async content(event, trigger, player) {
			await player.loseHp(1);
			player.addTempSkill("jlsg_zhongyong_effect");
		},
		subSkill: {
			effect: {
				locked: false,
				mod: {
					globalFrom(from, to, distance) {
						if (get.event().isPhaseUsing(from)) {
							return 1;
						}
					},
				},
				trigger: { player: ["phaseDrawBegin2", "phaseDiscardAfter"] },
				filter(event, player) {
					if (event.name == "phaseDraw") {
						return !event.numFixed && player.getDamagedHp() > 0;
					}
					return player.hasHistory("lose", evt => {
						return evt.type == "discard" && evt.getParent("phaseDiscard") === event && evt.cards.filterInD("od").length > 0;
					});
				},
				frequent(event, player) {
					return event.name == "phaseDraw" && get.effect(player, { name: "draw" }, player, player) > 0;
				},
				async cost(event, trigger, player) {
					if (trigger.name == "phaseDraw") {
						event.result = await player
							.chooseBool({
								prompt: get.prompt(event.skill),
								prompt2: `令你多摸${player.getDamagedHp()}张牌`,
								ai(event, player) {
									return get.effect(player, { name: "draw" }, player, player) > 0;
								},
								frequentSkill: event.frequentSkill,
							})
							.forResult();
					} else {
						const cards = player
							.getHistory("lose", evt => {
								return evt.type == "discard" && evt.getParent("phaseDiscard") === trigger && evt.cards.filterInD("od").length > 0;
							})
							.reduce((cards, evt) => {
								const cardsx = evt.cards.filterInD("od");
								cards.addArray(cardsx);
								return cards;
							}, []);
						event.result = await player
							.chooseTarget({
								createDialog: [`###${get.prompt(event.skill)}###令一名其他角色获得你弃牌阶段弃置的牌`, cards],
								filterTarget: lib.filter.notMe,
								ai(target) {
									const { player, cards } = get.event();
									return get.value(cards, target) * get.attitude(player, target);
								},
								cards,
							})
							.forResult();
						if (event.result?.bool) {
							event.result.cards = cards;
						}
					}
				},
				async content(event, trigger, player) {
					if (trigger.name == "phaseDraw") {
						trigger.num += player.getDamagedHp();
					} else {
						await event.targets[0].gain({
							cards: event.cards,
							animate: "gain2",
						});
					}
				},
			},
		},
	},
	jlsg_bozhan: {
		audio: "ext:极略/audio/skill:1",
		trigger: { global: "useCardAfter" },
		filter(event, player) {
			if (event.card.name != "sha") {
				return false;
			} else if (event.player != player && !event.targets.includes(player)) {
				return false;
			}
			// 描述为“此【杀】未造成伤害”，须检查整张杀的所有目标而非仅自己
			return !event.targets.some(target => target.hasHistory("damage", evt => evt.card == event.card));
		},
		direct: true,
		async content(event, trigger, player) {
			const targets = trigger.player == player ? trigger.targets : [player];
			while (targets.length) {
				const target = targets.shift();
				if (target?.isIn()) {
					await target
						.chooseToUse({
							prompt: `${get.translation(event.name)}:是否对${get.translation(trigger.player)}使用一张【杀】？`,
							filterCard(card, player) {
								return get.name(card) == "sha";
							},
							filterTarget: trigger.player,
							logSkill: [event.name, trigger.player],
						})
						.set(event.name, true);
				}
			}
		},
		global: "jlsg_bozhan_global",
		subSkill: {
			global: {
				charlotte: true,
				mod: {
					targetInRange(card) {
						if (get.event().jlsg_bozhan && get.name(card) === "sha") {
							return true;
						}
					},
				},
			},
		},
	},
	jlsg_qingxi: {
		shaRelated: true,
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "useCardToPlayered" },
		filter(event, player) {
			if (event.card.name != "sha") {
				return false;
			}
			return player.countCards("e") < event.target.countCards("e");
		},
		logTarget: "target",
		forced: true,
		async content(event, trigger, player) {
			trigger.directHit.add(trigger.target);
		},
	},
	jlsg_danshou: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			target: "useCardToTargeted",
		},
		filter(event, player) {
			return event.card.name == "sha" && player.canCompare(event.player);
		},
		logTarget: "player",
		forced: true,
		async content(event, trigger, player) {
			const result = await player.chooseToCompare(trigger.player).forResult();
			if (result?.bool) {
				await player.draw({ num: 2 });
				if (trigger.player.hasDiscardableCards(player, "he")) {
					await player.discardPlayerCard({
						target: trigger.player,
						position: "he",
						forced: true,
					});
				}
			} else {
				trigger.getParent().directHit.add(player);
			}
		},
	},
	jlsg_yonglie: {
		audio: "ext:极略/audio/skill:1",
		trigger: { global: "damageEnd" },
		filter(event, player) {
			return event.card && event.card.name == "sha" && event.notLink() && event.player.inRangeOf(player) && event.source?.isAlive();
		},
		logTarget: "source",
		check(event, player) {
			const losehp = get.effect(player, { name: "losehp" }, player, player),
				damage = get.damageEffect(event.source, player, player);
			return losehp + damage > 0;
		},
		async content(event, trigger, player) {
			await player.loseHp(1);
			await trigger.source.damage({ num: 1, source: player });
		},
	},
	jlsg_hengshi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseDiscardBegin" },
		frequent: true,
		filter(event, player) {
			return player.countCards("h");
		},
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			await player.draw(player.countCards("h"));
		},
		ai: {
			effect: {
				player(card, player, target) {
					let hs = player.countCards("h");
					if (player.hasSkill("jlsg_zhijiao")) {
						if (
							game.hasPlayer(function (cur) {
								return get.attitude(player, cur) > 3 && !cur.hasJudge("lebu") && cur != player;
							})
						) {
							if (hs >= 5 && !["wuzhong", "shunshou", "wugu"].includes(card.name)) {
								return "zeroplayertarget";
							}
						}
					}
				},
			},
		},
	},
	jlsg_zhijiao: {
		limited: true,
		mark: true,
		intro: {
			content: "limited",
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		filter(event, player) {
			return game
				.getGlobalHistory("cardMove", function (evt) {
					if (evt.name != "lose" || evt.type != "discard" || evt.player != player) {
						return false;
					}
					return evt.cards2.someInD("d");
				})
				.flatMap(evt => evt.cards2.filterInD("d"))
				.unique().length;
		},
		async cost(event, trigger, player) {
			const cards = game
				.getGlobalHistory("cardMove", function (evt) {
					if (evt.name != "lose" || evt.type != "discard" || evt.player != player) {
						return false;
					}
					return evt.cards2.someInD("d");
				})
				.flatMap(evt => evt.cards2.filterInD("d"))
				.unique();

			event.result = await player
				.chooseTarget(get.prompt2(event.skill), function (card, player, target) {
					return player != target;
				})
				.set("ai", function (target) {
					const { player, cards } = get.event();
					let cardnum = cards.length,
						att = lib.jlsg.ai.aiAttitude(player, target);
					if (att <= 0) {
						return 0;
					}
					let result = lib.jlsg.ai.aiTargetScore(player, target, "support") + Math.max(0, 9 - target.countCards("he"));
					if (target.hasJudge("lebu")) {
						result -= 2;
					}
					result = Math.max(1, result);
					result += att;
					if (cardnum >= 5) {
						return result;
					}
					if (player.hp == 2 && cardnum >= 4) {
						return result;
					}
					if (player.hp == 1) {
						return result;
					}
					return 0;
				})
				.set("cards", cards)
				.forResult();
			if (event.result?.bool) {
				event.result.cards = cards;
			}
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cards,
			} = event;
			player.awakenSkill("jlsg_zhijiao");
			await target.gain(cards, "gain2");
		},
		ai: {
			threaten: 0.8,
			order(skill, player) {
				if (!player.hasSkill("jlsg_zhijiao")) {
					return;
				}
				if (player.hp < player.maxHp && player.countCards("h") > 1) {
					return 10;
				}
				return 4;
			},
			result: {
				target(player, target) {
					if (!player.hasSkill("jlsg_zhijiao")) {
						return;
					}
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
			effect: {
				target(card, player, target) {
					if (!player.hasSkill("jlsg_zhijiao")) {
						return;
					}
					if (player == target && get.type(card) == "equip") {
						if (target.countCards("e", { subtype: get.subtype(card) }) > 0) {
							if (
								game.hasPlayer(function (current) {
									return current != target && get.attitude(target, current) > 3;
								})
							) {
								return 0;
							}
						}
					}
				},
			},
		},
	},
	jlsg_jiwux: {
		audio: "ext:极略/audio/skill:3",
		trigger: { player: "phaseUseBegin" },
		shaRelated: true,
		filter(event, player) {
			return player.countCards("h", "sha") > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard({
					prompt: get.prompt2(event.skill),
					filterCard(card, player) {
						return get.name(card) == "sha" && card.gaintag.filter(tag => tag.startsWith("jlsg_jiwux_")).length != 3;
					},
					ai(card) {
						return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) + get.player().getUseValue(card) * 0.3;
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.showCards(event.cards);
			const [card] = event.cards;
			const choiceList = ["此【杀】不计入次数限制", "此【杀】无距离限制，且可以额外指定1个目标", "此【杀】的伤害值+1"],
				list = [1, 2, 3].filter(key => !card.gaintag.some(tag => tag == `${event.name}_${key}`)).map(key => `选项${get.cnNumber(key, true)}`);
			const result = await player
				.chooseControl({
					choiceList,
					controls: list,
					ai(event, player) {
						return 0;
					},
				})
				.forResult();

			if (!result?.control || result.control == "cancel2") {
				return;
			} else if (result.control == "选项一") {
				player.addGaintag(card, "jlsg_jiwux_1");
				game.log(player, "所展示的", card, "不计入次数限制");
			} else if (result.control == "选项二") {
				player.addGaintag(card, "jlsg_jiwux_2");
				game.log(player, "所展示的", card, "无距离限制，且可以额外指定1个目标");
			} else if (result.control == "选项三") {
				player.addGaintag(card, "jlsg_jiwux_3");
				game.log(player, "所展示的", card, "伤害值+1");
			}
		},
		group: ["jlsg_jiwux_effect"],
		subSkill: {
			effect: {
				charlotte: true,
				locked: false,
				mod: {
					cardUsable(card, player) {
						const vcard = get.autoViewAs(card);
						if (vcard.name == "sha" && vcard.cards.some(cardx => cardx.hasGaintag?.("jlsg_jiwux_1"))) {
							return Infinity;
						}
					},
					targetInRange(card, player) {
						const vcard = get.autoViewAs(card);
						if (vcard.name == "sha" && vcard.cards.some(cardx => cardx.hasGaintag?.("jlsg_jiwux_2"))) {
							return true;
						}
					},
					selectTarget(card, player, range) {
						const vcard = get.autoViewAs(card);
						if (vcard.name == "sha" && vcard.cards.some(cardx => cardx.hasGaintag?.("jlsg_jiwux_2")) && range[1] != -1) {
							range[1]++;
						}
					},
				},
				trigger: { player: "useCard" },
				filter(event, player) {
					if (event.card.name != "sha") {
						return false;
					}
					for (let key of ["1", "3"]) {
						if (
							player.hasHistory("lose", evt => {
								if ((evt.relatedEvent || evt.getParent()) !== event) {
									return false;
								}
								return Object.values(evt.gaintag_map).flat().includes(`jlsg_jiwux_${key}`);
							})
						) {
							if (key == "1" && event.addCount !== false) {
								return true;
							} else if (key == "3") {
								return true;
							}
						}
					}
					return false;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					for (let key of ["1", "3"]) {
						if (
							player.hasHistory("lose", evt => {
								if ((evt.relatedEvent || evt.getParent()) !== trigger) {
									return false;
								}
								return Object.values(evt.gaintag_map).flat().includes(`jlsg_jiwux_${key}`);
							})
						) {
							if (key == "1") {
								trigger.addCount = false;
								const stat = player.getStat().card,
									name = trigger.card.name;
								if (typeof stat[name] == "number") {
									stat[name]--;
								}
							} else if (key == "3") {
								trigger.baseDamage++;
							}
						}
					}
				},
			},
		},
	},
	jlsg_daoshi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseJieshuBegin" },
		filter(event, player) {
			return event.player.hasGainableCards(player, "e");
		},
		async cost(event, trigger, player) {
			event.result = await trigger.player
				.chooseBool({
					prompt: get.prompt(event.skill, player),
					prompt2: "你摸一张牌，然后将装备区内一张牌交给其",
					ai(event, player) {
						const source = event.player;
						if (source == player) {
							return true;
						} else if (get.attitude(source, player) > 0 && source.countCards("e") < 2) {
							return true;
						}
						return player.hasCards("e", card => get.equipResult(player, source, card) < 0.7);
					},
				})
				.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			trigger.player.logSkill(event.name, player);
			await trigger.player.draw({ num: 1 });
			if (trigger.player.hasGainableCards(player, "e")) {
				await trigger.player.chooseToGive({
					target: player,
					position: "e",
					forced: true,
					visible: true,
				});
			}
		},
	},
	jlsg_lirang: {
		mark: true,
		marktext: "礼",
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
		audio: "ext:极略/audio/skill:2",
		enable: "chooseToUse",
		filter(event, player) {
			return player.countExpansions("jlsg_lirang") >= 2 && event.filterCard(get.autoViewAs({ name: "tao" }, "unsure"), player, event);
		},
		direct: true,
		chooseButton: {
			dialog(event, player) {
				return ui.create.dialog("礼让", player.getExpansions("jlsg_lirang"), "hidden");
			},
			select: [2, 2],
			check({ link }) {
				return get.value(link, false);
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_lirang_backup"));
				backup.cards = links;
				return backup;
			},
		},
		ai: {
			save: true,
			order(item, player) {
				let od = get.order({ name: "tao" }, player) + 0.2;
				return od;
			},
			result: {
				player(player) {
					if (get.event().dying) {
						return get.sgnAttitude(player, get.event().dying);
					}
					return Math.sign(get.effect_use(player, { name: "tao" }, player, player));
				},
			},
		},
		group: ["jlsg_lirang_gain"],
		subSkill: {
			backup: {
				audio: "jlsg_lirang",
				filterCard: lib.filter.none,
				selectCard: -1,
				viewAs: { name: "tao" },
				async precontent(event, _, player) {
					const { cards } = get.info("jlsg_lirang_backup");
					event.result.card = get.autoViewAs({ name: "tao" }, cards);
					event.result.cards = cards;
				},
			},
			gain: {
				trigger: { global: "phaseZhunbeiEnd" },
				filter(event, player) {
					if (event.player == player) {
						return false;
					}
					const liSuits = player.getExpansions("jlsg_lirang").map(c => get.suit(c, false));
					return event.player.hasCards("h", c => !liSuits.includes(get.suit(c)));
				},
				async cost(event, trigger, player) {
					const liSuits = player.getExpansions("jlsg_lirang").map(c => get.suit(c, false));
					event.result = await trigger.player
						.chooseCard({
							prompt: get.prompt(event.skill, player),
							prompt2: "将一张与所有「礼」花色均不同的手牌置于其武将牌上作为「礼」，然后你摸一张牌",
							position: "h",
							filterCard(card, player) {
								return !get.event().liSuits?.includes(get.suit(card));
							},
							ai(card) {
								if (get.event().att <= 0) {
									return -get.value(card);
								}
								return get.unuseful3(card);
							},
							att: get.attitude(trigger.player, player),
							liSuits,
						})
						.forResult();
				},
				popup: false,
				async content(event, trigger, player) {
					trigger.player.logSkill(event.name, player);
					await player.addToExpansion({
						cards: event.cards,
						source: trigger.player,
						animate: "give",
						log: true,
						gaintag: ["jlsg_lirang"],
					});
					await trigger.player.draw({ num: 1 });
				},
				ai: {
					threaten: 3,
				},
			},
		},
	},
	jlsg_xianshi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageBegin3" },
		filter(event, player) {
			return event.source?.isIn();
		},
		logTarget: "source",
		frequent: true,
		async content(event, trigger, player) {
			let result;
			if (!trigger.source.hasDiscardableCards(trigger.player, "h")) {
				result = { bool: false };
			} else {
				result = await trigger.source
					.chooseToDiscard({
						prompt: `${get.translation(player)}对你发动了“${get.translation(event.name)}”`,
						prompt2: "展示所有手牌并弃置其中一张，或令此伤害-1",
						position: "h",
						ai(card) {
							const { player, att, needsToDiscard } = get.event();
							if (att < 0) {
								if (needsToDiscard) {
									return 7 - get.value(card);
								}
								return 6 - get.value(card);
							}
							return 0;
						},
						att: get.attitude(trigger.source, player),
						needsToDiscard: trigger.source.needsToDiscard(),
					})
					.forResult();
			}
			if (result?.bool && result.cards?.length) {
				if (trigger.source.hasCards("h")) {
					await trigger.source.showHandcards();
				}
			} else {
				trigger.num--;
			}
		},
		ai: {
			effect: {
				target(card, player, target, current) {
					if (get.tag(card, "damage") && !player.hasSkillTag("jueqing", false, target) && !target.hasSkill("gangzhi")) {
						let hs = player.getCards("h");
						if (hs.length == 0) {
							return 0;
						} else if ((player.hasSkill("jiu") || player.hasSkill("tianxianjiu")) && card.name == "sha") {
							return;
						} else if (player.countCards("h") <= 1) {
							return 0;
						}
						let n = 0.5;
						if (
							player.getCards("h", function (cardx) {
								let value = 0;
								let aii = get.info(cardx).ai;
								if (aii && aii.value) {
									value = aii.value;
								} else if (aii && aii.basic) {
									value = aii.basic.value;
								}
								return value < 6;
							}) ||
							player.needsToDiscard()
						) {
							n = 0;
						}
						return [1, n];
					}
				},
			},
		},
	},
	jlsg_chengxiang: {
		inherit: "chengxiang",
		audio: "ext:极略/audio/skill:2",
	},
	jlsg_renxin: {
		inherit: "oldrenxin",
		audio: "ext:极略/audio/skill:2",
	},
	jlsg_midao: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			for (const current of game.players) {
				if (current.countCards("h") > player.countCards("h")) {
					return true;
				}
			}
			return false;
		},
		selectTarget: -1,
		filterTarget(card, player, target) {
			return target.countCards("h") > player.countCards("h") && player != target;
		},
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			for (const target of event.targets) {
				if (target.hasGainableCards(player, "h")) {
					await target.chooseToGive({
						target: player,
						position: "h",
						ai(card) {
							return -lib.jlsg.ai.aiCardWeight(card, get.event().player, get.player());
						},
						forced: true,
					});
				}
			}
			if (player.isMaxHandcard()) {
				await player.loseHp(1);
			}
		},
		ai: {
			order: 2,
			result: {
				player(player) {
					let cangain = 0;
					for (const current of game.players) {
						if (current.countCards("h") > player.countCards("h") && current.hasGainableCards(player, "h")) {
							cangain++;
						}
					}
					let maxh = true;
					let after = player.countCards("h") + cangain;
					for (const current of game.players) {
						if (current.hasGainableCards(player, "h") && current.countCards("h") - 1 > after) {
							maxh = false;
						}
					}
					if (maxh && cangain > 1 && player.hp > 2) {
						return 1;
					}
					if (maxh && player.hp == 2) {
						return -2;
					}
					if (maxh && (player.hp <= 1 || lib.jlsg.ai.aiNeedDefend(player)) && !player.countCards("h", "tao")) {
						return -10;
					}
					if (maxh && cangain <= 1) {
						return -1;
					}
					if (!maxh) {
						return cangain;
					}
					return 0;
				},
				target: -1,
			},
		},
	},
	jlsg_yishe: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.countCards("h") > 0;
		},
		filterTarget(card, player, target) {
			return target.countCards("h") <= player.countCards("h") && player != target;
		},
		async content(event, trigger, player) {
			player.swapHandcards(event.target);
		},
		ai: {
			order: 1,
			result: {
				player(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiCardsValue(target.getCards("h"), player) - jlsgAi.aiCardsValue(player.getCards("h"), player);
				},
				target(player, target) {
					return lib.jlsg.ai.aiCardsValue(player.getCards("h"), target) - lib.jlsg.ai.aiCardsValue(target.getCards("h"), target);
				},
			},
		},
	},
	jlsg_pudu: {
		unique: true,
		limited: true,
		audio: "ext:极略/audio/skill:1",
		enable: "phaseUse",
		selectTarget: -1,
		filterTarget(card, player, target) {
			return player != target;
		},
		skillAnimation: true,
		animationStr: "普渡",
		animationColor: "water",
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const lose_list = [];
			for (const target of event.targets) {
				const hs = target.getGainableCards(player, "h");
				if (hs.length) {
					lose_list.add([target, hs]);
				}
			}
			await game
				.loseAsync({
					player,
					cards: lose_list.flatMap(([target, cards]) => cards),
					lose_list,
					animate: "giveAuto",
				})
				.setContent(lib.jlsg.gaincardToOne);
			let timeout = 20;
			while (player.hasCards("h") && player.isMaxHandcard() && timeout > 0) {
				let num = player.countCards("h");
				const currents = game.filterPlayer(current => current != player).sortBySeat();
				while (currents.length) {
					const target = currents.shift();
					if (!target?.isIn() || !player.hasGainableCards(target, "h")) {
						continue;
					}
					await player.chooseToGive({ target, position: "h", forced: true });
					if (!player.isMaxHandcard()) {
						break;
					}
				}
				if (player.countCards("h") === num) {
					timeout--;
				}
			}
		},
		ai: {
			order: 4.5,
			result: {
				player(player, target) {
					let num = 0,
						list = [],
						listnum = 0;
					for (let i = 0; i < game.players.length - 1; i++) {
						list.push("0");
					}
					for (let i = 0; i < game.players.length; i++) {
						num += game.players[i].countCards("h");
					}
					const max = function () {
						for (let i = 0; i < list.length; i++) {
							if (+list[i] > num) {
								return true;
							}
						}
						return false;
					};
					while (!max()) {
						num--;
						list[listnum % (game.players.length - 1)]++;
						listnum++;
					}
					return num - player.countCards("h");
				},
				target(player, target) {
					let num = 0,
						list = [],
						listnum = 0;
					for (let i = 0; i < game.players.length - 1; i++) {
						list.push("0");
					}
					for (let i = 0; i < game.players.length; i++) {
						num += game.players[i].countCards("h");
					}
					const max = function () {
						for (let i = 0; i < list.length; i++) {
							if (+list[i] > num) {
								return true;
							}
						}
						return false;
					};
					while (!max()) {
						num--;
						list[listnum % (game.players.length - 1)]++;
						listnum++;
					}
					let nu = 0;
					for (let i = 0; i < game.players.length; i++) {
						if (target == game.players[i]) {
							nu = i;
						}
					}
					return (list[nu - 1] || 0) - target.countCards("h");
				},
			},
		},
	},
	jlsg_zongqing: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseDrawBegin" },
		check(event, player) {
			if (player.isDamaged() && player.countCards("h", { color: "red" })) {
				return 2;
			}
			if (player.countCards("h", "sha") && !player.countCards("h", "jiu")) {
				return 1;
			}
			return 0;
		},
		async content(event, trigger, player) {
			await player.judge({
				judge(card) {
					if (get.color(card) == "red" && player.isDamaged()) {
						return 2;
					}
					if (get.color(card) == "red") {
						return 1;
					}
					if (get.color(card) == "black" && player.countCards("h", "sha")) {
						return 1;
					}
					return 0;
				},
				async callback(event, trigger, player) {
					player.setStorage("jlsg_zongqing", event.judgeResult.color, true);
				},
			});
		},
		group: "jlsg_zongqing_show",
		subSkill: {
			show: {
				audio: false,
				trigger: { player: "phaseDrawEnd" },
				filter(event, player) {
					return player.hasStorage("jlsg_zongqing") && event.cards && event.cards.length;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const color = player.getStorage("jlsg_zongqing");
					player.removeStorage("jlsg_zongqing", true);
					if (!["red", "black", "none"].includes(color)) {
						return;
					}
					await player.showCards(trigger.cards);
					const cards = trigger.cards.reduce((list, card) => {
						const colorx = get.color(card);
						if (color != colorx && lib.filter.cardDiscardable(card, player, event)) {
							list.add(card);
						}
						return list;
					}, []);
					if (cards.length) {
						await player.modedDiscard({ cards });
						if (cards.some(card => get.color(card) === "black") && player.hasUseTarget("jiu")) {
							await player.chooseUseTarget({
								card: { name: "jiu", isCard: true },
								forced: true,
							});
						}
						if (cards.some(card => get.color(card) === "red") && player.hasUseTarget("tao")) {
							await player.chooseUseTarget({
								card: { name: "tao", isCard: true },
								forced: true,
							});
						}
					}
				},
			},
		},
	},
	jlsg_bugua: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "judgeBefore" },
		async content(event, trigger, player) {
			await player.showCards(get.cards(1, true), "牌堆顶的牌");
			const currents = [player, trigger.player];
			while (currents.length) {
				const current = currents.shift();
				if (!current.hasCards("h")) {
					continue;
				}
				const result = await current
					.chooseCard({
						prompt: current === player ? `###${get.translation(event.name)}：是否将一张手牌置于牌堆顶？###否则你令${get.translation(trigger.player)}将一张手牌置于牌堆顶` : `将一张手牌置于牌堆顶`,
						position: "h",
						ai(card) {
							const { player, att, tri, pileTopResult, getJudgeResult } = get.event();
							const result = getJudgeResult(card, player, tri).judge - pileTopResult.judge;
							if (att == 0 || result == 0) {
								return 0;
							}
							if (att > 0) {
								return result - get.value(card) / 2;
							}
							return -result - get.value(card) / 2;
						},
						forced: current !== player,
						att: get.attitude(current, trigger.player),
						tri: trigger,
						pileTopResult: getJudgeResult(ui.cardPile.firstChild, current, trigger),
						getJudgeResult,
					})
					.forResult();
				if (result?.bool && result.cards?.length) {
					const [card] = result.cards;
					await current.showCards(card, "置于牌堆顶");
					await current.lose(card, ui.cardPile, "insert", "visible");
					current.$throw(card, 1000);
					game.log(current, "将", card, "置于牌堆顶");
					break;
				}
			}
			return;
			function getJudgeResult(card, player, trigger) {
				let result = {
					card,
					name: card.name,
					number: get.number(card, player),
					suit: get.suit(card, player),
					color: get.color(card, player),
				};
				result.judge = trigger.judge(result);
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
		},
		ai: {
			tag: {
				rejudge: 1,
			},
		},
		group: ["jlsg_bugua_judgeAfter"],
		subSkill: {
			judgeAfter: {
				audio: "jlsg_bugua",
				trigger: { global: "judgeAfter" },
				filter(event, player) {
					return ["red", "black"].includes(event.result.color);
				},
				logTarget: "player",
				frequent(event, player) {
					const color = event.result.color;
					if (color == "red") {
						return get.effect(event.player, { name: "draw" }, player, player) > 0;
					} else if (color == "black") {
						return get.effect(event.player, { name: "guohe_copy2" }, event.player, player) > 0;
					}
					return false;
				},
				async cost(event, trigger, player) {
					const color = trigger.result.color;
					event.result = await player
						.chooseBool({
							prompt: get.prompt(event.skill, trigger.player),
							prompt2: `令其${color == "red" ? "摸" : "弃置"}一张牌`,
							ai(event, player) {
								return get.info(event.skill).frequent(event.getTrigger(), player);
							},
							frequentSkill: event.frequentSkill,
						})
						.forResult();
				},
				async content(event, trigger, player) {
					if (trigger.result.color == "red") {
						await trigger.player.draw({ num: 1 });
					} else if (trigger.result.color == "black") {
						if (trigger.player.hasDiscardableCards(trigger.player, "he")) {
							await trigger.player.chooseToDiscard({
								position: "he",
								forced: true,
							});
						}
					}
				},
			},
		},
	},
	jlsg_zhaoxin: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageEnd" },
		filter(event, player) {
			const suits = player
				.getCards("h")
				.map(card => get.suit(card))
				.unique();
			return lib.suit.some(suit => !suits.includes(suit));
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return get.attitude(player, event.player) < 0 && jlsgAi.aiCardsValue(event.player.getCards("h"), player) > 2;
		},
		async content(event, trigger, player) {
			await player.showHandcards();
			const suits = player
				.getCards("h")
				.map(card => get.suit(card))
				.unique();
			let num = lib.suit.filter(suit => !suits.includes(suit)).length;
			if (num > 0) {
				await player.draw({ num });
			}
		},
	},
	jlsg_zhihe: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return player.countDiscardableCards(player, "h") > 0;
		},
		prompt: "请选择你要保留的手牌",
		filterCard(card, player, event) {
			const suit = get.suit(card);
			if (ui.selected.cards.some(cardx => get.suit(cardx) == suit)) {
				return false;
			}
			return true;
		},
		check(card) {
			return get.value(card);
		},
		discard: false,
		lose: false,
		selectCard() {
			const player = get.player();
			const suits = player
				.getDiscardableCards(player, "h")
				.map(card => get.suit(card))
				.unique();
			return [suits.length, suits.length];
		},
		async content(event, trigger, player) {
			await player.showHandcards();
			const hs = player.getDiscardableCards(player, "h", card => !event.cards.includes(card));
			await player.discard(hs);
			await player.draw({ num: player.countCards("h") });
		},
		ai: {
			order: 2,
			result: {
				player(player) {
					const cards = player.getDiscardableCards(player, "h");
					const suits = cards.map(card => get.suit(card)).unique();
					let canget = suits.length * 2 - player.countCards("h");
					return canget + 0.1;
				},
			},
		},
	},
	jlsg_caijie: {
		audio: "ext:极略/audio/skill:1",
		trigger: { global: "phaseZhunbeiBegin" },
		filter(event, player) {
			return event.player != player && event.player.countCards("h") >= player.countCards("h") && player.countCards("h") > 0;
		},
		logTarget: "player",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (get.attitude(player, event.player) >= 0 || jlsgAi.aiNeedDefend(player)) {
				return false;
			}
			const win = jlsgAi.aiCompareWinRate(player, event.player);
			return win >= 0.7 || (win >= 0.5 && player.getCards("h").some(card => get.value(card) < 3));
		},
		async content(event, trigger, player) {
			const result = await player.chooseToCompare(trigger.player).forResult();
			if (result.bool) {
				await player.draw({ num: 2 });
			} else if (trigger.player.canUse("sha", player, false)) {
				await trigger.player.useCard({ card: { name: "sha" }, targets: [player], addCount: false });
			}
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_jilei: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "damageEnd" },
		filter(event, player) {
			return event.source && event.source.countCards("h") > 0;
		},
		logTarget: "source",
		check(event, player) {
			return get.effect(event.source, { name: "guohe_copy2", position: "h" }, event.player, player) > 0;
		},
		async content(event, trigger, player) {
			await trigger.source.showHandcards();
			const cards = {},
				types = ["basic", "trick", "equip"];
			for (const type of types) {
				cards[type] = getTypeCards(trigger.source, type);
			}
			const max = Math.max(...Object.values(cards).map(i => i.length));
			let result;
			if (Object.values(cards).filter(i => i.length === max).length == 1) {
				result = { control: Object.keys(cards).find(type => cards[type].length === max) };
			} else {
				result = await trigger.source
					.chooseControl({
						prompt: "请选择要全部弃置的手牌类别",
						controls: Object.keys(cards).filter(type => cards[type].length === max),
						ai(event, player) {
							const { controls, cards } = get.event();
							let result = [];
							for (const type of controls) {
								let values = get.value(cards[type], player);
								if (!result[1] || values < result[1]) {
									result = [type, values];
								}
							}
							return result[0];
						},
						cards,
					})
					.forResult();
			}
			if (result?.control && result.control != "cancel2") {
				await trigger.source.discard({ cards: cards[result.control] });
			}
			return;
			function getTypeCards(player, type) {
				return player.getDiscardableCards(player, "h", card => get.type2(card) === type);
			}
		},
	},
	jlsg_yanliang: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.countDiscardableCards(player, "he");
		},
		logTarget: "player",
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt2(event.skill, trigger.player),
					ai(card) {
						const { att, check } = get.event();
						if (!check || get.color(card) == "none") {
							if (!check && att < 0) {
								return get.unuseful2(card);
							}
							return 0;
						} else if (att > 0 && get.color(card) == "black") {
							return 8 - get.value(card);
						} else if (att < 0) {
							return 4 - get.value(card);
						}
						return 0;
					},
					chooseonly: true,
					att: get.attitude(player, trigger.player),
					check: (function () {
						const phase = trigger.getParent("phase");
						if (phase.player != trigger.player) {
							return false;
						}
						let num = trigger.num,
							index = phase.phaseList.findIndex(name => name.startsWith("phaseDraw"));
						if (index < num) {
							index = phase.phaseList.findIndex((name, i) => name.startsWith("phaseDraw") && i > num);
						}
						if (index == -1) {
							return false;
						}
						return true;
					})(),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard({ cards: event.cards });
			const phase = trigger.getParent("phase");
			const phaseList = phase.phaseList,
				num = phase.num,
				phaseDraw = [];
			while (phaseList.some((name, i) => name.startsWith("phaseDraw") && i > num)) {
				const name = phaseList.find((name, i) => name.startsWith("phaseDraw") && i > num);
				phaseList.remove(name);
				phaseDraw.push(name);
			}
			let insert;
			if (get.color(event.cards[0]) == "red") {
				insert = "phaseUse";
			} else if (get.color(event.cards[0]) == "black") {
				insert = "phaseDiscard";
			}
			const index = phaseList.findIndex(name => name.startsWith(insert));
			if (index == -1) {
				game.log(trigger.player, "的摸牌阶段消失了");
				phase.phaseList = phaseList;
				return;
			}
			game.log(trigger.player, "的摸牌阶段改为", insert == "phaseUse" ? "出牌" : "弃牌", "阶段后执行");
			phaseList.splice(index + 1, 0, ...phaseDraw);
			phase.phaseList = phaseList;
		},
	},
	jlsg_duzhi: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "recoverEnd", source: "damageSource" },
		filter(event, player) {
			if (!game.hasPlayer(current => current != player)) {
				return false;
			} else if (event.name == "recover") {
				return true;
			}
			return event.card && event.card.name == "sha" && get.color(event.card) == "red" && event.num > 0 && event.notLink();
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: (function () {
						if (trigger.name == "recover") {
							return `令一名其他角色失去${trigger.num}点体力，然后该角色可以对你使用一张【杀】`;
						}
						return `令至多${get.cnNumber(trigger.num)}名其他角色失去1点体力，然后这些角色可以依次对你使用一张【杀】`;
					})(),
					selectTarget: [1, trigger.name == "recover" ? 1 : trigger.num],
					filterTarget(_, player, target) {
						return target != player;
					},
					ai(target) {
						return get.effect(target, { name: "losehp" }, get.player(), get.player());
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			for (const target of event.targets) {
				await target.loseHp(trigger.name == "recover" ? trigger.num : 1);
				await target.chooseToUse({
					filterCard(card) {
						return get.name(card) == "sha";
					},
					filterTarget: player,
				});
			}
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_lieyi: {
		mod: {
			cardname(card, player, name) {
				if (card.name == "tao") {
					return "sha";
				} else if (card.name == "shan") {
					return "jiu";
				}
			},
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "useCard",
		},
		forced: true,
		filter(event, player) {
			if (!get.is.convertedCard(event.card) || event.cards.length !== 1) {
				return false;
			}
			const map = {
				tao: "sha",
				shan: "jiu",
			};
			for (const name in map) {
				if (event.card.name === map[name] && event.card.cards[0].name === name) {
					return true;
				}
			}
			return false;
		},
		async content(event, trigger, player) {},
	},
	jlsg_baoli: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return game.hasPlayer(current => {
				return current != player && (!current.hasCards("e") || current.hasCards("j"));
			});
		},
		filterTarget(card, player, target) {
			if (player == target) {
				return false;
			}
			return !target.hasCards("e") || target.hasCards("j");
		},
		async content(event, trigger, player) {
			await event.target.damage();
		},
		ai: {
			order: 4,
			result: {
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "attack");
				},
			},
		},
	},
	jlsg_huanbing: {
		onremove(player, skill) {
			const cards = player.getExpansions(skill);
			if (cards.length) {
				player.loseToDiscardpile(cards);
			}
		},
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { target: "shaBefore" },
		forced: true,
		async content(event, trigger, player) {
			trigger.cancel();
			await player.addToExpansion({ cards: trigger.cards, animate: "gain2", gaintag: [event.name] });
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (card.name == "sha") {
						return 0.5;
					}
				},
			},
		},
		group: "jlsg_huanbing_zhunbei",
		subSkill: {
			zhunbei: {
				audio: "jlsg_huanbing",
				trigger: {
					player: "phaseZhunbeiBegin",
				},
				filter(event, player) {
					return player.hasExpansions("jlsg_huanbing");
				},
				forced: true,
				async content(event, trigger, player) {
					while (player.hasExpansions("jlsg_huanbing")) {
						const card = player.getExpansions("jlsg_huanbing").shift();
						player.$phaseJudge(card);
						await player.lose({
							cards: [card],
							source: player,
							position: ui.ordering,
						});
						await player.judge({
							judge(card) {
								if (get.color(card) == "red") {
									return 1;
								} else if (get.color(card) == "black") {
									return -0.5;
								}
								return 0;
							},
							judge2(result) {
								return result.bool;
							},
							async callback(event, trigger, player) {
								if (event.judgeResult.color == "red") {
									await player.draw({ num: 1 });
								} else if (event.judgeResult.color == "black") {
									await player.loseHp(1);
								}
								await player.gain({
									cards: [event.getParent().gaincard],
									animate: "gain2",
								});
							},
							gaincard: card,
						});
						game.broadcastAll(() => ui.clear());
					}
				},
			},
		},
	},
	jlsg_hongyuan: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return player.countDiscardableCards(player, "h") && player.isDamaged() && game.hasPlayer(current => current.hasCards("ej"));
		},
		filterCard: lib.filter.cardDiscardable,
		selectCard() {
			return [1, get.player().getDamagedHp()];
		},
		check(card) {
			return 6 - get.value(card);
		},
		filterTarget: lib.filter.all,
		async content(event, trigger, player) {
			let num = event.cards.length;
			const info = [`${get.translation(event.name)}</br></br><div class="center text">选择获得至多${get.cnNumber(num)}张牌</div>`],
				currents = game.players,
				[target] = event.targets;
			for (const current of currents) {
				if (current.hasGainableCards(target, "ej")) {
					info.push('<div class="center text">' + get.translation(current) + "</div>");
				}
				const es = current.getGainableCards(target, "e");
				if (es.length) {
					info.push('<div class="center text">装备区</div>');
					info.push(es);
				}
				const js = current.getGainableCards(target, "j");
				if (js.length) {
					info.push('<div class="center text">判定区</div>');
					info.push(js);
				}
			}
			const result = await target
				.chooseButton({
					createDialog: info,
					selectButton: [1, num],
					filterButton({ link }, player) {
						return lib.filter.canBeGained(link, player, get.owner(link));
					},
					ai({ link }) {
						const { player } = get.event();
						const owner = get.owner(link);
						const att = lib.jlsg.ai.aiAttitude(player, owner);
						return lib.jlsg.ai.aiCardWeight(link, owner, player) - att;
					},
					forced: true,
				})
				.forResult();
			if (result?.bool && result.links?.length) {
				const lose_list = new Map();
				for (const link of result.links) {
					const owner = get.owner(link);
					let info = lose_list.get(owner) || [];
					info.add(link);
					lose_list.set(owner, info);
					owner.$giveAuto(link, target);
				}
				await game
					.loseAsync({
						player: target,
						cards: Array.from(lose_list.values()),
						lose_list: Array.from(lose_list.entries()),
						animate: "giveAuto",
					})
					.setContent(lib.jlsg.gaincardToOne);
			}
		},
	},
	jlsg_huaqiang: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			const suits = player
				.getDiscardableCards(player, "h")
				.map(card => get.suit(card))
				.unique();
			// X 为体力值且至多为4；花色最多4种，体力≥5时须按封顶后的 X 判定
			return suits.length >= Math.min(4, player.getHp());
		},
		selectCard() {
			return Math.min(4, get.player().getHp());
		},
		filterCard(card, player, event) {
			const suit = get.suit(card);
			if (ui.selected.cards.some(cardx => get.suit(cardx) === suit)) {
				return false;
			}
			return lib.filter.cardDiscardable(card, player, event);
		},
		check(card) {
			return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
		},
		complexCard: true,
		filterTarget(card, player, target) {
			return player != target;
		},
		async content(event, trigger, player) {
			await event.target.damage();
		},
		ai: {
			order: 8,
			expose: 0.2,
			result: {
				player(player) {
					return -player.getHp() / 10 - lib.jlsg.ai.aiCardsValue(player.getCards("he"), player) / 20;
				},
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "attack");
				},
			},
		},
	},
	jlsg_chaohuang: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		enable: "phaseUse",
		selectTarget: [1, Infinity],
		filterTarget(card, player, target) {
			return target.inRangeOf(player) && player.canUse({ name: "sha" }, target, false);
		},
		multitarget: true,
		delay: false,
		line: false,
		async content(event, trigger, player) {
			await player.loseHp(1);
			await player.useCard({ card: { name: "sha", isCard: true }, targets: event.targets, addCount: false });
		},
		ai: {
			order: 5,
			result: {
				player(player) {
					return Math.sign(get.effect(player, { name: "losehp" }, player, player));
				},
				target(player, target) {
					if (player.hp <= 1) {
						return 0;
					}
					return lib.jlsg.ai.aiDamageScore(player, target, 1) > 0 ? lib.jlsg.ai.aiTargetScore(player, target, "attack") : 0;
				},
			},
		},
	},
	jlsg_huilian: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		enable: "phaseUse",
		filterTarget(card, player, target) {
			return player != target;
		},
		async content(event, trigger, player) {
			await event.target.judge({
				judge(card) {
					if (get.player().isDamaged() && get.suit(card) == "heart") {
						return 2;
					}
					return 1;
				},
				async callback(event, trigger, player) {
					await player.gain({ cards: [event.card], animate: "gain2" });
					if (event.judgeResult.suit == "heart" && player.isDamaged()) {
						await player.recover({ num: 1 });
					}
				},
			});
		},
		ai: {
			order: 9,
			expose: 0.2,
			result: {
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "support") + (target.isDamaged() ? 1 : 0);
				},
			},
		},
	},
	jlsg_wenliang: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "judgeAfter" },
		filter(event, player) {
			return get.color(event.result.card) == "red";
		},
		frequent: "check",
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			await player.draw({ num: 1 });
		},
	},
	jlsg_qianhuan: {
		unique: true,
		init(player, skill) {
			let map = player.getStorage(skill, { list: {}, num: 2, start: false });
			if (get.config("double_character") === true || player.name2) {
				if (get.mode() === "guozhan") {
					map.start = true;
					player.addSkill("jlsg_qianhuan_show");
				}
				map.num = 4;
			}
			player.setStorage(skill, map, true);
		},
		onremove: true,
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["enterGame", "phaseBegin"],
			global: "phaseBefore",
		},
		preHidden: true,
		filter(event, player, name) {
			if (event.name == "phase") {
				return name == "phaseBegin" || game.phaseNumber == 0;
			}
			return true;
		},
		forced: true,
		async content(event, trigger, player) {
			let storage = player.getStorage(event.name, { list: {}, num: 2, start: false });
			if (!storage.start) {
				if (get.config("double_character") === true || player.name2) {
					await player.changeCharacter(["jlsgsk_zuoci"]);
					storage.start = true;
					player.setStorage(event.name, storage, true);
				}
			}
			event.num = storage.num;
			const extraCharacter = [];
			if (game.getExtensionConfig("极略", "jlsgsk_zuoci") && (player === game.me || player.isOnline())) {
				if (player.isUnderControl()) {
					game.swapPlayerAuto(player);
				}
				const id = lib.status.videoId++,
					filter = function (name) {
						if (name.indexOf("zuoci") > -1 || name.indexOf("xushao") > -1 || name.indexOf("jlsgsoul_sp_") > -1) {
							return true;
						}
						return game.filterPlayer2().some(current => get.nameList(current).includes(name));
					};
				if (event.isMine()) {
					let dialog = ui.create.characterDialog("heightset", filter);
					dialog.videoId = id;
					dialog.open();
				} else if (event.isOnline()) {
					event.player.send(
						(id, filter) => {
							let dialog = ui.create.characterDialog("heightset", filter);
							dialog.videoId = id;
							dialog.open();
						},
						id,
						filter
					);
				}
				const resultA = await player.chooseButtonOL([[player, { dialog: id, selectButton: [1, 3] }]]).forResult();
				if (resultA?.[player.playerid]?.links?.length) {
					extraCharacter.addArray(resultA[player.playerid].links);
				}
			}
			const characterlist = lib.jlsg.characterList.slice().randomSort(),
				map = {};
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				characterlist.removeArray(get.nameList(current));
			}
			characterlist.removeArray(extraCharacter);
			for (let name of extraCharacter) {
				characterlist.unshift(name);
			}
			for (let name of characterlist) {
				if (name.indexOf("zuoci") > -1 || name.indexOf("xushao") > -1 || name.indexOf("jlsgsoul_sp_") > -1) {
					continue;
				}
				let skills = (get.character(name).skills || []).filter(skill => {
					if (lib.jlsg.skillDisabled(skill, player)) {
						return false;
					} else if (Object.values(storage.list).flat().includes(skill)) {
						return false;
					}
					let info = get.info(skill);
					return !info.zhuSkill && !info.limited && !info.juexingji && !info.hiddenSkill && !info.dutySkill;
				});
				if (skills.length) {
					map[name] = skills;
				}
				if (Object.keys(map).length > 2) {
					break;
				}
			}
			if (!Object.keys(map).length) {
				return;
			}
			if (Object.values(storage.list).flat().length) {
				map[player.name] = Object.values(storage.list).flat();
			}
			if (player.isUnderControl()) {
				game.swapPlayerAuto(player);
			}
			const switchToAuto = function () {
				_status.imchoosing = false;
				let skills = Object.values(map)
					.flat()
					.sort(function (a, b) {
						return get.skillRank(b) - get.skillRank(a);
					});
				if (event.dialog) {
					event.dialog.close();
				}
				if (event.control) {
					event.control.close();
				}
				return Promise.resolve({
					bool: true,
					skills: skills.slice(0, event.num),
				});
			};
			const chooseButton = function (player, map, num) {
				const { promise, resolve } = Promise.withResolvers();
				const event = get.event();
				event.num ??= num;
				player ??= event.player;
				if (!event._result) {
					event._result = {};
				}
				event._result.skills = [];
				let rSkill = event._result.skills;
				event.dialog = ui.create.dialog(`千幻：请选择获得至多${get.cnNumber(event.num)}个技能`, "hidden");
				for (const name of Object.keys(map)) {
					const table = document.createElement("div");
					table.classList.add("add-setting");
					table.style.margin = "0";
					table.style.width = "100%";
					table.style.position = "relative";
					table.style.display = "flex";
					table.style.justifyContent = "flex-start";
					table.style.alignItems = "center";
					const tdc = ui.create.buttonPresets.character(name, "character");
					for (const item in tdc.node) {
						if (item == "name") {
							tdc.node.name.style.writingMode = "horizontal-tb";
						} else {
							tdc.node[item].hide();
						}
					}
					tdc.style.height = "40px";
					table.appendChild(tdc);
					const skills = map[name];
					for (let i = 0; i < skills.length; i++) {
						const td = ui.create.div(".shadowed.reduce_radius.pointerdiv.tdnode");
						td.link = skills[i];
						td.innerHTML = "<span>" + get.translation(skills[i]) + "</span>";
						td.setNodeIntro(get.translation(skills[i]), get.skillInfoTranslation(skills[i], player));
						td.addEventListener(lib.config.touchscreen ? "touchend" : "click", function () {
							if (_status.dragged) {
								return;
							}
							if (_status.justdragged) {
								return;
							}
							_status.tempNoButton = true;
							setTimeout(function () {
								_status.tempNoButton = false;
							}, 500);
							let link = this.link;
							if (!this.classList.contains("bluebg")) {
								if (rSkill.length >= event.num) {
									return;
								}
								rSkill.add(link);
								this.classList.add("bluebg");
							} else {
								this.classList.remove("bluebg");
								rSkill.remove(link);
							}
						});
						table.appendChild(td);
					}
					event.dialog.content.appendChild(table);
				}
				event.dialog.add("　　");
				if (!map[player.name]) {
					event.dialog.add("　　");
				}
				event.dialog.open();
				event.switchToAuto = function () {
					_status.imchoosing = false;
					event._result = "ai";
					resolve(event._result);
					if (event.dialog) {
						event.dialog.close();
					}
					if (event.control) {
						event.control.close();
					}
				};
				event.control = ui.create.control("ok", function (link) {
					event._result.bool = true;
					event.dialog.close();
					event.control.close();
					game.resume();
					_status.imchoosing = false;
					resolve(event._result);
				});
				for (let i = 0; i < event.dialog.buttons.length; i++) {
					event.dialog.buttons[i].classList.add("selectable");
				}
				game.pause();
				game.countChoose();
				return promise;
			};
			let next;
			if (event.isMine()) {
				next = chooseButton(player, map, event.num);
			} else if (event.isOnline()) {
				const { promise, resolve } = Promise.withResolvers();
				event.player.send(chooseButton, player, map, event.num);
				event.player.wait(async result => {
					if (result == "ai") {
						result = await switchToAuto();
					}
					resolve(result);
				});
				game.pause();
				next = promise;
			} else {
				next = switchToAuto();
			}
			let result = await next;
			game.resume();
			if (result === "ai") {
				result = await switchToAuto();
			}
			const skills = result.skills.unique();
			const removeSkill = Object.values(storage.list)
					.flat()
					.filter(skill => player.hasSkill(skill, null, false, false) && !skills.includes(skill)),
				addSkill = skills.filter(skill => !player.hasSkill(skill, null, false, false));
			const list = {};
			delete map[player.name];
			for (const name in storage.list) {
				map[name] ??= [];
				map[name].addArray(storage.list[name]);
			}
			for (const name in map) {
				const preadd = map[name].filter(skill => skills.includes(skill));
				if (preadd.length) {
					list[name] = preadd;
				}
			}
			const entries = Object.entries(map);
			const remove = entries.filter(([_, skillsx]) => skillsx.some(i => removeSkill.includes(i))).flatMap(i => [i[0]]),
				add = entries.filter(([_, skillsx]) => skillsx.some(i => addSkill.includes(i))).flatMap(i => [i[0]]);
			await lib.jlsg.changeCharacter(player, add, remove);
			await player.changeSkills(addSkill, removeSkill).set("$handle", lib.jlsg.changeSkillsHandle);
			storage.list = list;
			player.setStorage(event.name, storage, true);
		},
		subSkill: {
			show: {
				trigger: {
					player: "showCharacterEnd",
				},
				filter(event, player) {
					return get.mode() === "guozhan" && player.name2;
				},
				forced: true,
				async content(event, trigger, player) {
					const info = get.character("jlsgsk_zuoci");
					let group = player.group === "unknown" ? info[1] : player.group;
					const to = "gz_shibing" + (info[0] == "male" ? 1 : 2) + group;
					if (!lib.character[to]) {
						game.broadcastAll(
							(info, to, group) => {
								lib.character[to] = [info[0], group, 0, [], [`character:${to.slice(3, 11)}`, "unseen"]];
								lib.translate[to] = `${get.translation(group)}兵`;
							},
							info,
							to,
							group
						);
					}
					await player.changeCharacter(["jlsgsk_zuoci", to]);
					player.removeSkill(event.name);
				},
			},
		},
		ai: {
			threaten: 2.5,
		},
	},
	jlsg_jinglun: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		trigger: { global: ["respond", "useCard"] },
		filter(event, player) {
			if (!event.respondTo) {
				return false;
			}
			const cards = [];
			if (event.player == player && player != event.respondTo[0]) {
				if (get.itemtype(event.respondTo[1]) == "card") {
					cards.push(event.respondTo[1]);
				} else if (event.respondTo[1].cards) {
					cards.addArray(event.respondTo[1].cards);
				}
			} else if (event.player != player && player == event.respondTo[0]) {
				cards.addArray(event.cards);
			}
			return cards.filterInD("od").length > 0;
		},
		logTarget(event, player) {
			if (event.player == player) {
				return event.respondTo[0];
			}
			return event.player;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				source = event.respondTo?.[0],
				card = get.itemtype(event.respondTo?.[1]) == "card" ? event.respondTo[1] : event.respondTo?.[1]?.cards?.[0];
			if (!card) {
				return false;
			}
			const holder = event.player == player ? source : event.player;
			return holder && jlsgAi.aiCardWeight(card, holder, player) > (jlsgAi.aiNeedDefend(player) ? 4 : 1);
		},
		async content(event, trigger, player) {
			let cards = [];
			if (trigger.player == player && player != trigger.respondTo[0]) {
				if (get.itemtype(trigger.respondTo[1]) == "card") {
					cards.push(trigger.respondTo[1]);
				} else if (trigger.respondTo[1].cards) {
					cards.addArray(trigger.respondTo[1].cards);
				}
			} else if (trigger.player != player && player == trigger.respondTo[0]) {
				cards.addArray(trigger.cards);
			}
			cards = cards.filterInD("od");
			if (cards.length) {
				await player.gain({ cards, animate: "gain2" });
			}
		},
	},
	jlsg_ruzong: {
		hiddenCard(player, name) {
			if (_status.connectMode && name == "wuxie" && player.countCards("hs") > 0) {
				return true;
			}
			const map = {
				shan: "wuxie",
				wuxie: "shan",
			};
			return name && name in map && player.hasCards("hes", { name: map[name] });
		},
		audio: "ext:极略/audio/skill:1",
		enable: ["chooseToUse", "chooseToRespond"],
		filter(event, player) {
			const map = {
				shan: "wuxie",
				wuxie: "shan",
			};
			for (const name in map) {
				if (event.filterCard(get.autoViewAs({ name }, "unsure"), player, event) && player.hasCards("hs", { name: map[name] })) {
					return true;
				}
			}
			return false;
		},
		prompt: "将闪当做无懈可击，无懈可击牌当做闪使用或打出",
		viewAs(cards, player) {
			if (!cards?.length) {
				return null;
			}
			const map = {
				shan: "wuxie",
				wuxie: "shan",
			};
			return { name: map[get.name(cards[0], player)] };
		},
		position: "hs",
		filterCard(card, player, event) {
			event = event || get.event();
			const filter = event._backup.filterCard,
				namex = get.name(card, player),
				map = {
					shan: "wuxie",
					wuxie: "shan",
				};
			if (!(namex in map)) {
				return false;
			}
			const name = map[namex];
			if (name) {
				return filter(get.autoViewAs({ name }, "unsure"), player, event);
			}
			return false;
		},
		check(card) {
			return 8 - get.value(card);
		},
		ai: {
			respondShan: true,
			skillTagFilter(player, tag) {
				if (!player.hasCards("hs", { name: "wuxie" })) {
					return false;
				}
			},
		},
	},
	jlsg_leiji: {
		audio: "ext:极略/audio/skill:1",
		trigger: { global: "useCard" },
		filter(event, player) {
			return event.card.name == "shan" && event.player != player;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "你可以将牌堆或弃牌堆里的一张【闪电】置入一名角色的判定区",
					filterTarget(card, player, target) {
						return target.canAddJudge("shandian");
					},
					ai(target) {
						const player = get.player();
						return get.effect(target, { name: "shandian" }, player, player) + lib.jlsg.ai.aiTargetScore(player, target, "attack") * 0.2;
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets,
				card = get.cardPile(card => card.name == "shandian");
			if (card) {
				if (target.canAddJudge(card, player)) {
					target.$gain(card);
					await target.addJudge(card);
				}
			} else {
				game.log("牌堆和弃牌堆中没有【闪电】了");
				player.chat("牌堆和弃牌堆中没有【闪电】了");
			}
		},
	},
	jlsg_shanxi: {
		mod: {
			targetEnabled(card) {
				if (card.name == "shandian") {
					return false;
				}
			},
		},
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "addJudgeBefore",
			target: "useCardToTarget",
			global: "judgeEnd",
		},
		filter(event, player) {
			if (event.name != "judge") {
				return event.card.name == "shandian";
			}
			return [event.result.card].someInD("od") && event.card && event.card.name == "shandian" && event.player != player;
		},
		forced: true,
		priority: 15,
		async content(event, trigger, player) {
			if (trigger.name == "addJudge") {
				trigger.cancel();
				const owner = get.owner(trigger.card);
				if (owner?.getCards("hej").includes(trigger.card)) {
					await owner.lose(trigger.card, ui.discardPile);
				} else {
					await game.cardsDiscard(trigger.card);
				}
				game.log(trigger.card, "进入了弃牌堆");
			} else if (trigger.name == "useCardToTarget") {
				trigger.getParent()?.targets.remove(player);
				game.log(trigger.card, "对", player, "无效");
			} else {
				await player.gain({ cards: [trigger.result.card], animate: "gain2" });
			}
		},
	},
	jlsg_guhuo: {
		audio: "ext:极略/audio/skill:3",
		trigger: { global: "phaseBegin" },
		filter(event, player) {
			return player.canCompare(event.player);
		},
		logTarget: "player",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (get.attitude(player, event.player) >= 0 || jlsgAi.aiNeedDefend(player)) {
				return false;
			}
			const win = jlsgAi.aiCompareWinRate(player, event.player);
			return win >= 0.7 || (win >= 0.5 && player.getCards("h").some(card => get.value(card) < 3));
		},
		async content(event, trigger, player) {
			let result = await player.chooseToCompare(trigger.player).forResult();
			if (result?.bool) {
				const list = get.inpileVCardList(([type, _, name, nature]) => {
					if (!["basic", "trick"].includes(type)) {
						return false;
					}
					const vcard = get.autoViewAs({ name, nature, isCard: true }, []);
					return player.hasUseTarget(vcard);
				});
				if (list.length) {
					result = await player
						.chooseButton({
							createDialog: ["蛊惑", [list, "vcard"]],
							ai({ link: [_, __, name, nature] }) {
								return get.player().getUseValue(get.autoViewAs({ name, nature, isCard: true }, []));
							},
						})
						.forResult();
					if (result?.bool && result.links?.length) {
						const vcard = get.autoViewAs({ name: result.links[0][2], nature: result.links[0][3], isCard: true }, []);
						await player.chooseUseTarget({ card: vcard, cards: [] });
					}
				}
			} else {
				await player.damage({ source: trigger.player });
			}
		},
		ai: {
			threaten: 4,
			expose: 0.1,
		},
	},
	jlsg_fulu: {
		audio: "ext:极略/audio/skill:3",
		trigger: { player: "damageEnd" },
		getIndex(event) {
			return event.num;
		},
		getTargets(player) {
			let damage = player
					.getAllHistory("damage", evt => {
						return evt.source && evt.source.isIn();
					})
					.map(evt => evt.source)
					.reverse()
					.unique()
					.slice(0, 3),
				recover = game
					.getAllGlobalHistory("changeHp", evt => {
						if (evt.player != player || !evt.parent) {
							return false;
						}
						if (evt.parent.name != "recover") {
							return false;
						}
						if (evt.parent.source && evt.parent.source.isIn()) {
							return true;
						}
						return evt.getParent(2)?.player?.isIn();
					})
					.map(evt => evt.parent.source || evt.getParent(2).player)
					.reverse()
					.slice(0, 3);
			return [damage, recover];
		},
		filter(event, player) {
			const [damage, recover] = get.info("jlsg_fulu").getTargets(player);
			return event.num > 0 && (damage.length || recover.length);
		},
		async cost(event, trigger, player) {
			const [damage, recover] = get.info(event.skill).getTargets(player);
			let str = "###符箓：是否令最近三名对你造成伤害的角色依次随机弃置一张牌，最近三次令你回复体力的角色各摸一张牌？###";
			str += `<div class='center text'>打你的人：${damage.length ? get.translation(damage) : "无"}</div><br>`;
			str += `<div class='center text'>帮你的人：${recover.length ? get.translation(recover) : "无"}</div>`;
			const result = await player
				.chooseBool(str)
				.set("info", [damage, recover])
				.set("ai", (event, player) => {
					const jlsgAi = lib.jlsg.ai,
						[damage, recover] = get.event().info;
					let v = 0;
					for (const p of damage) {
						v += get.attitude(player, p) > 0 ? -1 : 1;
					}
					for (const p of recover) {
						v += get.attitude(player, p) > 0 ? 1 : -1;
					}
					return v >= 0;
				})
				.forResult();
			let targets = [...damage, ...recover].unique().sortBySeat();
			event.result = {
				bool: result?.bool,
				targets: targets,
				cost_data: {
					damage: damage.sortBySeat(),
					recover: recover,
				},
			};
		},
		async content(event, trigger, player) {
			const { damage, recover } = event.cost_data;
			for (let target of damage) {
				if (target.isIn()) {
					let hs = target.getDiscardableCards(player, "he");
					if (hs.length > 0) {
						await target.discard(hs.randomGet());
					}
				}
			}
			if (recover.length) {
				await game.asyncDraw(recover);
			}
		},
	},
	jlsg_guixiu: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "phaseDiscardBefore" },
		filter(event, player) {
			return !player.hasHistory("sourceDamage");
		},
		frequent: true,
		async content(event, trigger, player) {
			trigger.cancel();
			await player.draw({ num: 1 });
		},
	},
	jlsg_cunsi: {
		derivation: "jlsg_yongjue",
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "die" },
		forceDie: true,
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget: lib.filter.notMe,
					ai(target) {
						const player = get.player();
						return lib.jlsg.ai.aiTargetScore(player, target, "disrupt") + lib.jlsg.ai.aiCardsValue(target.getCards("hej"), player) * 0.15;
					},
				})
				.forResult();
		},
		skillAnimation: true,
		animationColor: "orange",
		async content(event, trigger, player) {
			const cards = player.getCards("hej");
			if (cards.length) {
				player.$throw(cards);
				game.log(cards, "被移出了游戏");
				await player.lose(cards, ui.special);
				game.broadcastAll(cards => {
					_status.jlsg_cunsi_cards ??= [];
					_status.jlsg_cunsi_cards.addArray(cards);
				}, cards);
			}
			const [target] = event.targets;
			await target.addSkills("jlsg_yongjue");
		},
	},
	jlsg_yongjue: {
		audio: "ext:极略/audio/skill:2",
		logAudio(event, player) {
			const sex = player.hasSex("male") ? "m" : "f",
				num = event.name == "damage" ? "1" : "2";
			return [`ext:极略/audio/skill/jlsg_yongjue_${sex}${num}.mp3`];
		},
		trigger: { source: ["damageBegin1", "die"] },
		filter(event, player) {
			if (event.name == "damage") {
				return event.card && event.card.name == "sha" && event.notLink();
			}
			return event.player != player;
		},
		forced: true,
		async content(event, trigger, player) {
			if (trigger.name == "damage") {
				trigger.num++;
			} else {
				const cards = _status.jlsg_cunsi_cards || [];
				if (cards.length) {
					await player.gain({ cards, animate: "draw", log: true });
				}
			}
		},
		ai: {
			damageBonus: true,
		},
	},
	jlsg_gongshen: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return player.countDiscardableCards(player, "he") > 2;
		},
		position: "he",
		selectCard: 3,
		filterCard: lib.filter.cardDiscardable,
		check(card, event) {
			return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
		},
		async content(event, trigger, player) {
			await player.draw({ num: 1 });
			if (player.isMinHandcard() && player.isDamaged()) {
				await player.recover({ num: 1 });
			}
		},
		ai: {
			order(item, player) {
				return lib.jlsg.ai.aiPhaseOrder(player || get.player(), "defend");
			},
			result: {
				player(player) {
					if (!player.isDamaged()) {
						return -2;
					}
					let less = !game.hasPlayer(function (target) {
						return player.countCards("h") - 2 > target.countCards("h");
					});
					if (less) {
						return 1;
					}
					return 0;
				},
			},
		},
	},
	jlsg_jianyue: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseJieshuBegin" },
		filter(event, player) {
			if (ui.discardPile.hasChildNodes() == false) {
				return false;
			}
			return event.player.isMinHandcard();
		},
		logTarget: "player",
		frequent: "check",
		check(event, player) {
			return get.effect(event.player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			if (trigger.player.ai.shown > player.ai.shown) {
				player.addExpose(0.3);
			}
			while (trigger.player.isMinHandcard() && ui.discardPile.hasChildNodes()) {
				let card = get.discardPile(true, "random");
				if (card) {
					await trigger.player.gain({ cards: [card], animate: "gain2" });
				}
			}
		},
		ai: {
			threaten: 1.1,
		},
	},
	jlsg_pengri: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		async content(event, trigger, player) {
			await player.draw({ num: 2 });
			event.targets = game
				.filterPlayer(current => {
					return current != player && player.inRangeOf(current);
				})
				.sortBySeat();
			if (event.targets.length) {
				player.line(event.targets);
			}
			for (const target of event.targets) {
				await target.chooseToUse({
					prompt: `是否对${get.translation(player)}使用一张【杀】？`,
					filterCard(card, player) {
						return get.name(card) == "sha";
					},
					filterTarget: player,
				});
			}
		},
		ai: {
			order: 9,
			result: {
				player(player) {
					const shotter = game.filterPlayer(p => p != player);
					let sha = 0;
					for (const shot of shotter) {
						if (player.inRangeOf(shot) && shot.mayHaveSha() && get.effect_use(player, { name: "sha" }, shot, player) > 0) {
							sha++;
						}
					}
					const shan = player.countCards("hs", { name: "shan" });
					if (sha > 3 && player.hp <= 2) {
						return -1;
					}
					if (shan >= sha) {
						return 1;
					}
					if (sha == 0) {
						return 2;
					}
					return 0;
				},
			},
		},
	},
	jlsg_danmou: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageEnd" },
		filter(event, player) {
			return event.source?.isAlive() && event.source != player && (event.source.countCards("h") || player.countCards("h"));
		},
		check(event, player) {
			let phlength = player.countCards("h"),
				thlength = event.source.countCards("h");
			if (get.attitude(player, event.source) <= 0) {
				let cardlength = player.countCards("h");
				for (let i = 0; i < phlength; i++) {
					if (get.value(player.getCards("h")[i]) > 7) {
						cardlength--;
					}
				}
				return cardlength < thlength;
			} else {
				if (_status.currentPhase == event.source) {
					if (event.source.countUsed("sha") <= 0) {
						return false;
					}
					return event.source.needsToDiscard();
				} else {
					if (event.source.hp < player.hp) {
						return phlength >= thlength;
					}
				}
			}
		},
		async content(event, trigger, player) {
			await player.swapHandcards(trigger.source);
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (player.countCards("h") <= target.countCards("h")) {
						return;
					}
					if (get.tag(card, "damage") && get.attitude(player, target) < 0) {
						return [1, player.countCards("h") - target.countCards("h") - 1];
					}
				},
			},
		},
	},
	jlsg_fushe: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			return event.player.inRangeOf(player) && event.player != player;
		},
		logTarget: "player",
		async cost(event, trigger, player) {
			const result = await player
				.chooseControl({
					prompt: get.prompt2(event.skill, trigger.player),
					controls: [...lib.suit.map(suit => `${suit}2`), "cancel2"],
					ai(event, player) {
						const target = get.event().target,
							counts = { heart: 0, diamond: 0, club: 0, spade: 0 };
						if (get.attitude(player, target) >= 0 || !target.countCards("he")) {
							return "cancel2";
						}
						for (const card of target.getCards("he")) {
							const suit = get.suit(card, false);
							if (suit in counts) {
								counts[suit] += lib.jlsg.ai.aiCardWeight(card, target, player) / 4;
							}
						}
						for (const card of get.discarded()) {
							const suit = get.suit(card, false);
							if (suit in counts) {
								counts[suit] -= 0.2;
							}
						}
						return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] + "2";
					},
				})
				.forResult();
			event.result = {
				bool: result?.control && result.control != "cancel2",
				cost_data: { control: result?.control },
			};
		},
		async content(event, trigger, player) {
			const suit = event.cost_data.control;
			let message = `<span style="color: ${["heart2", "diamond2"].includes(suit) ? "#631515" : "rgba(0,0,0,0.8)"}; font-size: 200%;">${get.translation(suit.slice(0, -1))}</span>`;
			player.say(message);
			game.log(player, "选择了", suit);
			// 记录所声明的花色与对应阶段角色，避免多次发动累加数组导致花色比较失效
			player.setStorage(event.name, { suit: suit.slice(0, -1), target: trigger.player }, true);
		},
		group: "jlsg_fushe_effect",
		global: "jlsg_fushe_globalAI",
		subSkill: {
			effect: {
				trigger: {
					global: "phaseUseEnd",
				},
				filter(event, player) {
					const info = player.getStorage("jlsg_fushe", null);
					return info && event.player == info.target;
				},
				logTarget: "player",
				forced: true,
				async content(event, trigger, player) {
					const info = player.getStorage("jlsg_fushe", null);
					if (!info) {
						return;
					}
					player.removeStorage("jlsg_fushe", true);
					if (get.discarded().some(card => get.suit(card, false) == info.suit)) {
						await trigger.player.damage();
						await player.draw();
					}
				},
			},
			globalAI: {
				ai: {
					effect: {
						player(card, player, target) {
							const currents = game.filterPlayer(current => current.hasSkill("jlsg_fushe"));
							if (!currents.length) {
								return;
							}
							const cards = card?.cards || [card];
							let eff = 0;
							for (const current of currents) {
								const info = current.getStorage("jlsg_fushe", null);
								if (!info || info.target !== player || !cards.some(cardx => get.suit(cardx, false) == info.suit)) {
									continue;
								}
								eff += lib.jlsg.ai.aiDamageScore(current, player) / 10;
							}
							return [1, eff];
						},
					},
				},
			},
		},
		ai: {
			threaten(player, target) {
				return get.attitude(target, player) < 0 ? 2 : -1;
			},
		},
	},
	jlsg_ziguo: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			// 描述为“令一名已受伤的角色”，含自己，与 filterTarget/AI 一致
			return game.hasPlayer(cur => cur.isDamaged());
		},
		filterTarget(card, player, target) {
			return target.isDamaged();
		},
		async content(event, trigger, player) {
			await event.target.draw(2);
			player.addTempSkill("jlsg_ziguo_debuff");
		},
		subSkill: {
			debuff: {
				mod: {
					maxHandcard(player, num) {
						return num - 2;
					},
				},
			},
		},
		ai: {
			order: 4,
			result: {
				target(player, target) {
					if (player.getHandcardLimit() <= 2) {
						if (!player.hasSkill("jlsg_shangdao")) {
							return 0;
						}
					}
					let lastedCard = Math.min(player.getHandcardLimit() - 2, 0);
					let currentLastCard = lastedCard;
					if (
						lastedCard +
							game.countPlayer(function (cur) {
								if (cur != player && cur.countCards("h") > currentLastCard && !cur.isTurnedOver()) {
									currentLastCard++;
									return true;
								}
								return false;
							}) <=
						player.maxHp - 2
					) {
						return 0;
					}
					if (get.attitude(player, target) <= 0) {
						return 0;
					}
					let result = Math.max(5 - target.countCards("h"), 1.1);
					if (player == target) {
						return Math.max(result - 1, 1);
					}
					return result;
				},
			},
		},
	},
	jlsg_shangdao: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseZhunbeiBegin" },
		filter(event, player) {
			return event.player.countCards("h") > player.countCards("h");
		},
		forced: true,
		async content(event, trigger, player) {
			const cards = get.cards(1, true);
			await player.showCards(cards, "商道");
			await player.gain({ cards, animate: "draw2" });
		},
	},
	jlsg_hengjiang: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseDiscardBegin" },
		async cost(event, trigger, player) {
			const result = await player
				.chooseControl({
					prompt: get.prompt(event.skill),
					controls: ["手牌上限+1", "手牌上限-1", "cancel2"],
					ai(event, player) {
						const hs = player.countDiscardableCards(player, "h"),
							num = player.needsToDiscard();
						if (
							game.hasPlayer(current => {
								return get.effect(current, { name: "guohe_copy2", position: "ej" }, player, player) > 0;
							})
						) {
							let diff = hs - num;
							if (diff >= 0 && diff < 2) {
								return "手牌上限-1";
							}
						}
						return "手牌上限+1";
					},
				})
				.forResult();
			event.result = {
				bool: typeof result?.index === "number" && result.control !== "cancel2",
				cost_data: { index: result?.index },
			};
		},
		async content(event, trigger, player) {
			const { index } = event.cost_data;
			player.setStorage("jlsg_hengjiang_effect", index == 0 ? 1 : -1, true);
			player.addTempSkill("jlsg_hengjiang_effect");
		},
		subSkill: {
			effect: {
				onremove: true,
				mod: {
					maxHandcard(player, num) {
						return num + player.getStorage("jlsg_hengjiang_effect", 0);
					},
				},
				audio: false,
				trigger: { player: "phaseDiscardEnd" },
				filter(event) {
					return event.cards?.length > 0;
				},
				async cost(event, trigger, player) {
					const num = trigger.cards.length,
						targets = game.filterPlayer();
					const info = [`${get.translation(event.name)}</br></br><div class="center text">选择并弃置至多${get.cnNumber(num)}张牌</div>`];
					for (const target of targets) {
						if (target.hasDiscardableCards(player, "ej")) {
							info.push('<div class="center text">' + get.translation(target) + "</div>");
						}
						const es = target.getDiscardableCards(player, "e");
						if (es.length) {
							info.push('<div class="center text">装备区</div>');
							info.push(es);
						}
						const js = target.getDiscardableCards(player, "j");
						if (js.length) {
							info.push('<div class="center text">判定区</div>');
							info.push(js);
						}
					}
					const result = await player
						.chooseButton({
							createDialog: info,
							selectButton: [1, num],
							filterButton({ link }, player) {
								return lib.filter.canBeDiscarded(link, player, get.owner(link));
							},
							ai({ link }) {
								const { player } = get.event();
								const owner = get.owner(link);
								const att = lib.jlsg.ai.aiAttitude(player, owner);
								return lib.jlsg.ai.aiCardWeight(link, owner, player) - att;
							},
						})
						.forResult();
					event.result = {
						bool: result?.bool,
						cards: result?.links || [],
					};
				},
				async content(event, trigger, player) {
					const lose_list = new Map();
					for (const card of event.cards) {
						const owner = get.owner(card);
						let info = lose_list.get(owner) || [];
						info.add(card);
						lose_list.set(owner, info);
					}
					await game.loseAsync({ lose_list: Array.from(lose_list.entries()) }).setContent("discardMultiple");
				},
			},
		},
	},
	jlsg_zhuanshan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					ai(target) {
						const player = get.player();
						return player === target ? -10 : lib.jlsg.ai.aiTargetScore(player, target, "support");
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			await target.draw({ num: 1 });
			if (!target.hasCards("hej")) {
				return;
			}
			const result = await player
				.choosePlayerCard({
					target,
					position: "hej",
					ai({ link }) {
						const evt = get.event();
						return lib.jlsg.ai.aiCardWeight(link, evt.target, evt.player);
					},
					forced: true,
				})
				.forResult();
			if (result?.bool && result.links?.length) {
				const [card] = result.links;
				const position = get.position(card);
				target.$throw(position == "h" ? 1 : [card], 1000);
				await target.lose({ cards: result.links, position: ui.cardPile, insert: true });
				game.log(player, "将", target, "的", position == "h" ? "一张牌" : card, "置于牌堆顶");
			}
		},
	},
	jlsg_zhenlie: {
		audio: "ext:极略/audio/skill:1",
		trigger: { target: "useCardToTarget" },
		filter(event, player) {
			return event.player != player && (event.card.name == "sha" || get.type(event.card) == "trick");
		},
		check(event, player) {
			if (event.getParent().excluded.includes(player)) {
				return false;
			} else if (get.attitude(player, event.player) > 0) {
				return false;
			} else if (get.tag(event.card, "respondSha")) {
				if (player.countCards("h", { name: "sha" }) == 0) {
					return true;
				}
			} else if (get.tag(event.card, "respondShan")) {
				if (player.countCards("h", { name: "shan" }) == 0) {
					return true;
				}
			} else if (get.tag(event.card, "damage")) {
				if (player.countCards("h") < 2) {
					return true;
				}
			} else if (event.card.name == "shunshou" && player.hp > 2) {
				return true;
			}
			return false;
		},
		priority: 10,
		async content(event, trigger, player) {
			await player.loseHp();
			trigger.getParent().excluded.add(player);
			if (!player.countCards("he")) return;
			let result = await player
				.chooseToDiscard("你可以弃置一张牌，令" + get.translation(trigger.player) + "展示所有手牌并弃置与之花色相同的牌", "he")
				.set("ai", function (card) {
					const { att } = get.event();
					if (att > 0) {
						return 0;
					}
					return 6 - get.value(card);
				})
				.set("att", get.attitude(player, trigger.player))
				.forResult();
			if (result.bool) {
				const cards = trigger.player.getCards("h", { suit: get.suit(result.cards[0]) });
				await trigger.player.showHandcards();
				if (!cards.length) {
					await trigger.player.loseHp();
				} else {
					await trigger.player.discard(cards);
				}
			}
		},
		ai: {
			expose: 0.3,
		},
	},
	jlsg_miji: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
		filter(event, player, name) {
			if (name == "phaseZhunbeiBegin") {
				return player.isDamaged();
			}
			if (name == "phaseJieshuBegin") {
				return player.isMinHp();
			}
		},
		frequent: true,
		async content(event, trigger, player) {
			let result = await player
				.chooseControl("basic", "equip", "trick")
				.set("ai", function () {
					const { player } = get.event();
					if (player.countCards("he", "trick") == 0) return "trick";
					return "basic";
				})
				.forResult();
			// get.type 对延时锦囊返回 "delay"，按类别匹配须用 get.type2
			const card = get.cardPile2(card => get.type2(card) == result.control, "random");
			if (card) {
				await player.showCards("秘计", card);
				result = await player
					.chooseTarget("将" + get.translation(card) + "交给一名角色")
					.set(
						"ai",
						function (target) {
							const att = get.attitude(get.player(), target);
							if (get.event().du) {
								return -att;
							}
							return att;
						},
						true
					)
					.set("du", card.name == "du")
					.forResult();
				if (result.bool) {
					if (result.targets[0].ai.shown > player.ai.shown) {
						player.addExpose(0.2);
					}
					await result.targets[0].gain(card, "gain");
				}
			} else {
				player.chat("部身鸽门，牌堆没有" + get.translation(result.control) + "牌了？");
			}
		},
	},
	jlsg_yongji: {
		audio: "ext:极略/audio/skill:2",
		trigger: { source: "damageSource" },
		filter(event, player) {
			const phase = event.getParent("phaseUse");
			return event.card && event.card.name == "sha" && phase && phase.player == player;
		},
		forced: true,
		async content(event, trigger, player) {
			const num = Math.min(3, player.getDamagedHp());
			if (num > 0) {
				await player.draw({ num });
			}
			let storage = player.getStorage("jlsg_yongji_buff", 0);
			player.setStorage("jlsg_yongji_buff", ++storage, true);
			player.addTempSkill("jlsg_yongji_buff");
		},
		subSkill: {
			buff: {
				charlotte: true,
				onremove: true,

				mod: {
					cardUsable(card, player, num) {
						if (card.name == "sha" && player.getStorage("jlsg_yongji_buff", 0) > 0) {
							return num + player.getStorage("jlsg_yongji_buff");
						}
					},
				},
			},
		},
	},
	jlsg_wuzhi: {
		audio: "ext:极略/audio/skill:1",
		forced: true,
		priority: 2,
		trigger: { player: "phaseJieshuBegin" },
		filter(event, player) {
			let shaFulfilled = () => {
				const shaTemplate = get.autoViewAs({ name: "sha", isCard: true }),
					numUsed = player.countUsed("sha", true);
				let num = lib.card["sha"].usable;
				if (!num) {
					return true;
				}
				num = game.checkMod(shaTemplate, player, num, "cardUsable", player);
				return !num || num <= numUsed;
			};
			return !shaFulfilled();
		},
		async content(event, trigger, player) {
			await player.damage({ nosource: true });
			const card = get.cardPile2("sha");
			if (card) {
				await player.gain({ cards: [card], animate: "gain2" });
			}
		},
	},
	// 真有你的啊 用别人的字做技能名
	jlsg_yidu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		usable: 1,
		filter(event, player) {
			if (_status.currentPhase == player || !_status.currentPhase?.countCards("h")) {
				return false;
			}
			const evt = event.getl(player);
			return evt?.hs?.length > 0;
		},
		frequent: "check",
		check(event, player) {
			return get.effect(player, { name: "draw" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			const suits = [...new Set(trigger.getl(player).hs.map(card => get.suit(card)))];
			let num = _status.currentPhase.countCards("h", card => suits.includes(get.suit(card)));
			if (num > 0) {
				await player.draw({ num });
			}
		},
		ai: {
			threaten: 0.5,
			effect: {
				target(card, player, target, result2, islink) {
					if (_status.currentPhase == target) {
						return;
					}
					if (card.name == "guohe" || card.name == "liuxinghuoyu") {
						return 1 - 0.1 * (_status.currentPhase?.countCards("h") || 0);
					}
				},
			},
		},
	},
	jlsg_zhubao: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		getIndex(event, player) {
			return game
				.filterPlayer(current => {
					if (current == player) {
						return false;
					}
					const evt = event.getl(current);
					return evt?.hs?.length;
				})
				.sortBySeat();
		},
		getNum(event, player, target) {
			const suits = [...new Set(event.getl(target).hs.map(card => get.suit(card)))];
			return player.countCards("h", card => suits.includes(get.suit(card)));
		},
		filter(event, player, name, target) {
			if (_status.currentPhase != player || !player.countCards("h")) {
				return false;
			} else if (player.hasStorage("jlsg_zhubao_use", target)) {
				return false;
			}
			return true;
		},
		prompt2(event, player, name, target) {
			const num = get.info("jlsg_zhubao").getNum(event, player, target);
			return `摸${get.cnNumber(num)}张牌`;
		},
		async content(event, trigger, player) {
			const target = event.indexedData;
			player.markAuto("jlsg_zhubao_use", [target]);
			player.addTempSkill("jlsg_zhubao_use");
			const { getNum } = get.info(event.name);
			const num = getNum(trigger, player, target);
			if (num > 0) {
				await player.draw({ num });
			}
		},
		subSkill: {
			use: {
				charlotte: true,
				onremove: true,
			},
		},
	},
	jlsg_buqu: {
		audio: "ext:极略/audio/skill:2",
		inherit: "buqu",
	},
	jlsg_fenji: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			global: "useCardToTargeted",
		},
		filter(event, player) {
			return event.card.name == "sha";
		},
		logTarget: "target",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (player.hp <= 1 || jlsgAi.aiNeedDefend(player) || !(player !== event.target && get.attitude(player, event.target) > 0)) {
				return false;
			}
			return jlsgAi.aiSupportScore(player, event.target, "draw", 2) + get.effect(player, { name: "losehp" }, player, player) > 0;
		},
		async content(event, trigger, player) {
			if (trigger.target.ai.shown > player.ai.shown) {
				player.addExpose(0.3);
			}
			await player.loseHp(1);
			await trigger.target.draw({ num: 2 });
		},
	},
	jlsg_jiaomei: {
		audio: "ext:极略/audio/skill:1",
		usable: 1,
		trigger: {
			player: "useCardToPlayered",
		},
		logTarget: "target",
		filter(event, player) {
			if (!player.isPhaseUsing()) {
				return false;
			}
			return get.type(event.card) == "trick" || event.card.name == "sha";
		},
		check(event, player) {
			if (event.card.name == "tiesuo") {
				return false;
			}
			const target = event.target;
			let effect = 0.5 * get.effect(target, { name: "tiesuo" }, player, player);
			if (player.hasSkill("jlsg_huoshui")) {
				effect += (target.isLinked() ? -0.8 : 0.8) * get.effect(target, { name: "shunshou" }, player, player);
				effect += (target.isLinked() ? 1 : 0.2) * get.damageEffect(target, player, player);
			}
			if (target.isLinked() && !target.hasSkillTag("noturn")) {
				effect += get.attitude(player, target) * (target.isTurnedOver() ? 8 : -8);
			}
			return effect > 0;
		},
		prompt2(event, player) {
			return `令${get.translation(event.target)}${event.target.isLinked() ? "重置并翻面" : "横置"}`;
		},
		async content(event, trigger, player) {
			if (trigger.target.isLinked()) {
				await trigger.target.link();
				await trigger.target.turnOver();
			} else {
				await trigger.target.link();
			}
		},
	},
	jlsg_huoshui: {
		audio: "ext:极略/audio/skill:1",
		trigger: {
			player: "phaseJieshuBegin",
		},
		filter(event, player) {
			return game.hasPlayer(p => p.isTurnedOver() || p.isLinked());
		},
		check(event, player) {
			let effect = 0;
			for (const p of game.filterPlayer()) {
				const sign = lib.jlsg.ai.aiAttitude(player, p) < 0 ? 1 : -1;
				if (p.isLinked()) {
					effect += sign * get.effect(p, { name: "shunshou" }, player, player);
				}
				if (p.isTurnedOver()) {
					effect += sign * get.damageEffect(p, player, player);
				}
			}
			return effect > 0;
		},
		async content(event, trigger, player) {
			let targets = game.filterPlayer(current => current.isLinked());
			for (const target of targets) {
				if (target.hasGainableCards(player, "he")) {
					await player.gainPlayerCard({ target, position: "he", forced: true });
				}
			}
			targets = game.filterPlayer(current => current.isTurnedOver());
			for (const target of targets) {
				await target.damage();
			}
		},
	},
	jlsg_hubu: {
		audio: "ext:极略/audio/skill:1",
		trigger: { player: "damageEnd", source: "damageSource" },
		filter(event) {
			return event.card && event.card.name == "sha";
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: `可以令除你外的任意角色进行一次判定；若结果不为黑桃，则视为你对其使用一张【决斗】（此【决斗】不能被【无懈可击】响应）。`,
					filterTarget: lib.filter.notMe,
					ai(target) {
						return get.effect(target, { name: "juedou", isCard: true, storage: { nowuxie: true } }, get.player(), get.player());
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			const result = await target
				.judge({
					judge(card) {
						if (get.suit(card) == "spade") {
							return 1;
						}
						return -0.5;
					},
					judge2: result => result.bool,
				})
				.forResult();
			if (!result?.bool) {
				const vcard = get.autoViewAs({ name: "juedou", isCard: true, storage: { nowuxie: true } }, []);
				if (player.canUse(vcard, target)) {
					await player.useCard({
						card: vcard,
						cards: [],
						targets: [target],
						nowuxie: true,
					});
				}
			}
		},
	},
	jlsg_yuhua: {
		locked: false,
		onremove: true,
		intro: {
			content: "手牌上限-#",
		},
		mod: {
			maxHandcard(player, num) {
				if (player.storage.jlsg_yuhua) {
					return num - (player.storage.jlsg_yuhua || 0);
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { source: "damageBegin2", player: "damageBegin4" },
		filter(event, player) {
			return event.card && get.type(event.card, "trick") == "trick";
		},
		check(event, player) {
			if (player == event.player) {
				return true;
			} else if (get.attitude(player, event.player) > 0) {
				return true;
			} else if (get.damageEffect(event.player, player, player, event.nature) <= 0) {
				return true;
			}
			return false;
		},
		async content(event, trigger, player) {
			trigger.cancel();
			await player.draw({ num: 1 });
			let num = player.getStorage(event.name, 0);
			player.setStorage(event.name, ++num, true);
		},
		ai: {
			halfneg: true,
			notrick: true,
			notricksource: true,
			skillTagFilter(player, tag, arg) {
				if (tag == "notrick") {
					return true;
				}
				return get.attitude(player, get.player()) >= 0 || lib.jlsg.ai.aiNeedDefend(player);
			},
		},
	},
	jlsg_dengxian: {
		unique: true,
		juexingji: true,
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.getHandcardLimit() == 0;
		},
		forced: true,
		skillAnimation: true,
		animationColor: "orange",
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const result = await player
				.chooseControl({
					prompt: `###${get.translation(event.name)}：请选择一项###${get.skillInfoTranslation(event.name)}`,
					controls: ["额外摸牌阶段", "额外出牌阶段"],
					ai(event, player) {
						const hs = player.getCards("h");
						return lib.jlsg.ai.aiScene(player) === "defend" || hs.filter(card => player.getUseValue(card) > 0).length < 2 ? 0 : 1;
					},
				})
				.forResult();
			if (typeof result?.index === "number") {
				if (result.index === 0) {
					game.log(player, "选择替换为摸牌阶段");
				} else {
					game.log(player, "选择替换为出牌阶段");
				}
				player.setStorage("jlsg_dengxian_effect", result.index, true);
				player.addSkill("jlsg_dengxian_effect");
			}
		},
		subSkill: {
			effect: {
				charlotte: true,
				mark: true,
				intro: {
					nocount: true,
					content(content, player, skill) {
						let str = "将弃牌阶段";
						if (content === 0) {
							str += "替换为摸牌阶段";
						} else if (content === 1) {
							str += "替换为出牌阶段";
						}
						return str;
					},
				},
				audio: "jlsg_dengxian",
				trigger: { player: ["phaseBegin", "phaseDiscardBefore"] },
				filter(event, player) {
					return player.hasStorage("jlsg_dengxian_effect");
				},
				silent: true,
				async content(event, trigger, player) {
					const action = ["phaseDraw", "phaseUse"][player.getStorage("jlsg_dengxian_effect", 0)];
					if (!action) {
						return;
					}
					if (trigger.name == "phase") {
						if (trigger.player != player) {
							return;
						}
						const { phaseList } = trigger;
						while (phaseList.some(name => name.startsWith("phaseDiscard"))) {
							let index = phaseList.findIndex(name => name.startsWith("phaseDiscard"));
							if (index > -1) {
								phaseList.splice(index, 1, action);
							}
						}
						trigger.phaseList = phaseList;
					} else {
						trigger.cancel();
						let next = player[action]();
						event.next.remove(next);
						trigger.getParent().next.push(next);
					}
				},
			},
		},
	},
	jlsg_tiance: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					ai(target) {
						const player = get.player();
						return lib.jlsg.ai.aiTargetScore(player, target, "support") + target.countCards("hej") * 0.1;
					},
				})
				.set("suit", suit)
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			const judge = await target.judge().forResult();
			const { suit } = judge || {};
			if (!suit) {
				return;
			}
			event.result = judge;
			const result = await player
				.chooseControl({
					prompt: `请选择${get.translation(target)}获得牌的区域`,
					controls: ["牌堆", "弃牌堆", "角色"],
					ai(event, player) {
						const suit = get.event().suit;
						const controls = get.event().controls;
						const discardCount = Array.from(ui.discardPile.childNodes).filter(c => get.suit(c, false) == suit).length;
						const foeCards = game.filterPlayer(c => get.attitude(player, c) < 0).reduce((sum, c) => sum + c.countCards("he", { suit }), 0);
						if (discardCount > 0 && controls.includes("弃牌堆")) {
							return controls.indexOf("弃牌堆");
						}
						return controls.indexOf(foeCards > 0 ? "角色" : "牌堆");
					},
				})
				.forResult();
			if (typeof result?.index === "number") {
				game.log(player, "选择了", result.control);
				if (result.control == "弃牌堆") {
					let validCards = Array.from(ui.discardPile.childNodes).filter(c => c.suit === suit);
					if (validCards.length) {
						const cards = validCards.randomGets(2);
						await target.gain({ cards, animate: "gain2" });
					}
				} else if (result.control == "角色") {
					// 描述要求“除其以外的随机一名角色”；竭心手动构造的事件无 event.target，须用局部 target
					const tagetx = game.filterPlayer(p => p != target && p.hasGainableCards(target, "he", c => get.suit(c) == suit)).randomGet();
					if (tagetx) {
						const cards = tagetx.getGainableCards(target, "he", c => get.suit(c) == suit).randomGets(2);
						await target.gain({ source: tagetx, cards, animate: "giveAuto" });
					}
				} else {
					let validCards = Array.from(ui.cardPile.childNodes).filter(c => c.suit === suit);
					if (validCards.length) {
						const cards = validCards.randomGets(2);
						await target.gain({ cards, animate: "draw2" });
					}
				}
			}
		},
	},
	jlsg_jiexin: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageEnd" },
		direct: true,
		async content(event, trigger, player) {
			let logged = false;
			while (true) {
				let result = await player
					.chooseTarget({
						prompt: get.prompt2(event.name),
						ai(target) {
							return lib.jlsg.ai.aiTargetScore(get.player(), target, "support");
						},
					})
					.forResult();
				if (!result?.bool || !result.targets?.length) {
					return;
				} else if (!logged) {
					player.logSkill(event.name);
				}
				let next = game.createEvent("jlsg_tiance");
				next.player = player;
				next.targets = result.targets;
				next.setContent(async (event, trigger, player) => {
					player.logSkill(event.name, event.targets);
					await get.info(event.name).content(event, trigger, player);
				});
				result = await next.forResult();
				if (!logged && result?.color && trigger.card && result.color === get.color(trigger.card)) {
					logged = true;
					continue;
				}
				return;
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
						} else if (target.hp >= 4) {
							return [1, get.tag(card, "damage") * 1.5];
						} else if (target.hp == 3) {
							return [1, get.tag(card, "damage") * 1];
						} else if (target.hp == 2) {
							return [1, get.tag(card, "damage") * 0.5];
						}
					}
				},
			},
		},
	},
	jlsg_zhengnan: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			let vcard = get.autoViewAs({ name: "nanman", isCard: true, storage: { jlsg_zhengnan: true } }, []);
			return target.hasUseTarget(vcard);
		},
		async content(event, trigger, player) {
			const target = event.targets[0],
				card = get.autoViewAs({ name: "nanman", isCard: true, storage: { jlsg_zhengnan: true } }, []);
			await target.chooseUseTarget(card, true);
		},
		ai: {
			order(item, player) {
				return get.order({ name: "nanman" }, player) + 0.5;
			},
			result: {
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "attack") + get.damageEffect(target, player, player) * 0.5;
				},
				player: 1,
			},
			threaten: 0.5,
		},
		group: ["jlsg_zhengnan_damage"],
		subSkill: {
			damage: {
				audio: "jlsg_zhengnan",
				forced: true,
				trigger: { global: "damageEnd" },
				filter(event, player) {
					return event.card && event.card.name == "nanman" && event.card.storage?.jlsg_zhengnan;
				},
				async content(event, trigger, player) {
					let drawer = [player, trigger.source].filter(p => p.isIn());
					await game.asyncDraw(drawer);
				},
			},
		},
	},
	jlsg_tongxin: {
		limited: true,
		audio: (function () {
			const str = "ext:极略/audio/skill/jlsg_tongxin_";
			return ["m", "f"].flatMap(sex => [`${str}${sex}1.mp3`, `${str}${sex}2.mp3`]);
		})(), //["ext:极略/audio/skill/jlsg_tongxin_m.mp3", "ext:极略/audio/skill/jlsg_tongxin_f.mp3"],
		logAudio(event, player) {
			const str = "ext:极略/audio/skill/jlsg_tongxin_",
				nameList = get.nameList(player);
			let sex;
			if (nameList.includes("jlsgsk_baosanniang")) {
				sex = "m";
			} else if (nameList.includes("jlsgsk_guansuo")) {
				sex = "f";
			} else if (player.hasSex("male")) {
				sex = "m";
			} else {
				sex = "f";
			}
			return [sex].flatMap(sex => [`${str}${sex}1.mp3`, `${str}${sex}2.mp3`]);
		},
		enable: "chooseToUse",
		filter(event, player) {
			return event.type == "dying" && event.dying === player;
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			await player.recoverTo(2);
			const list = ["jlsgsk_guansuo", "jlsgsk_baosanniang"],
				players = game.filterPlayer2();
			for (const current of players) {
				const nameList = get.nameList(current);
				// 极略武将名为 jlsgsk_ 前缀，须与同技能 logAudio 的 includes 写法一致
				if (nameList.includes("jlsgsk_guansuo")) {
					list.remove("jlsgsk_guansuo");
				}
				if (nameList.includes("jlsgsk_baosanniang")) {
					list.remove("jlsgsk_baosanniang");
				}
			}
			if (!list.length) {
				return;
			}
			const result = await player
				.chooseButton({
					createDialog: [`${get.translation(event.name)}：是否替换武将牌？`, [list, "character"]],
					ai(button) {
						return get.rank(button.link) + lib.jlsg.ai.aiSkillValue(button.link, get.player());
					},
				})
				.forResult();
			if (result?.bool && result.links?.length) {
				let name = player.name;
				if (player.name2) {
					if (!get.character(player.name).skills.includes(event.name)) {
						if (get.character(player.name2).skills.includes(event.name)) {
							name = player.name2;
						}
					}
				}
				await player.reinitCharacter(name, result.links[0]);
			}
		},
		ai: {
			order: 6,
			save: true,
			skillTagFilter(player) {
				if (!get.event().dying || get.event().dying != player || player.storage.jlsg_tongxin) {
					return false;
				}
			},
			result: {
				player(player, target) {
					const evt = get.event();
					return lib.jlsg.ai.aiSaveScore(player, target || evt.dying, evt.source);
				},
			},
		},
	},
	jlsg_jianwu: {
		mod: {
			cardUsable(card, player) {
				if (card.name == "sha") {
					const history = player.getAllHistory("useCard").at(-1);
					if (!history?.card || get.type(history.card) !== "basic") {
						return;
					}
					return Infinity;
				}
			},
			targetInRange(card, player) {
				if (card.name == "sha") {
					const history = player.getAllHistory("useCard").at(-1);
					if (!history?.card || get.type(history.card) !== "basic") {
						return;
					}
					return true;
				}
			},
			selectTarget(card, player, range) {
				if (card.name != "sha") {
					return;
				}
				const history = player.getAllHistory("useCard").at(-1);
				if (!history?.card || get.type(history.card) !== "basic") {
					return;
				}
				if (range[1] == -1) {
					return;
				}
				range[1] += 1;
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "useCard1" },
		filter(event, player) {
			if (event.card.name != "sha") {
				return false;
			}
			const history = player.getAllHistory("useCard", evt => evt != event).at(-1);
			if (!history?.card || get.type(history.card) !== "basic") {
				return false;
			}
			return true;
		},
		forced: true,
		async content(event, trigger, player) {},
	},
	jlsg_zhennan: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		trigger: { global: "useCardToTargeted" },
		filter(event, player) {
			return event.isFirstTarget && (event.card.name == "sha" || get.type(event.card) == "trick") && event.targets.length > 1;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: `对其中一名角色造成一点伤害`,
					filterTarget(card, player, target) {
						return get.event().targets?.includes(target);
					},
					ai(target) {
						return get.damageEffect(target, get.player(), get.player());
					},
					targets: trigger.targets,
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await event.targets[0].damage();
		},
	},
	jlsg_shemi: {
		onremove: true,
		intro: {
			markcount(storage, player, skill) {
				storage ??= player.getStorage(skill, { draw: 0 });
				return storage.draw;
			},
			content(storage, player, skill) {
				storage ??= player.getStorage(skill, { last: 0, draw: 0 });
				let str = "弃牌阶段记录弃牌数：" + storage.last;
				if (storage.draw > 0) {
					str = `摸牌阶段摸牌数+${get.cnNumber(storage.draw)}<br>` + str;
				}
				return str;
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "chooseToDiscardBegin" },
		filter(event, player) {
			return event.getParent().name == "phaseDiscard" && event.selectCard;
		},
		forced: true,
		direct: true,
		async content(event, trigger, player) {
			trigger.selectCard[1] = Infinity;
			const { rewrite } = get.info(event.name);
			rewrite(trigger, player);
		},
		rewrite(trigger, player) {
			if (player.getStorage("jlsg_shemi", { draw: 0, last: 0 }).last == trigger.selectCard[0]) {
				const cards = player.getCards(player, "h", card => lib.filter.cardDiscardable(card, player, trigger));
				if (cards.length > trigger.selectCard[0]) {
					const card = cards.map(c => [c, trigger.ai(c)]).sort((pair1, pair2) => pair1[1] - pair2[1])[0][0];
					const originalAI = trigger.ai;
					trigger
						.set("ai", card => {
							const { jlsg_shemi_card, originalAI } = get.event();
							return (card == jlsg_shemi_card ? 5 : 0) + originalAI(card);
						})
						.set("jlsg_shemi_card", card)
						.set("originalAI", originalAI);
				}
			}
		},
		group: ["jlsg_shemi_draw", "jlsg_shemi_record", "jlsg_shemi_force"],
		subSkill: {
			draw: {
				charlotte: true,
				audio: "jlsg_shemi",
				trigger: { player: "phaseDrawBegin2" },
				filter(event, player) {
					if (event.numFixed) {
						return false;
					}
					return player.getStorage("jlsg_shemi", { draw: 0 }).draw > 0;
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.num += player.getStorage("jlsg_shemi", { draw: 0 }).draw;
				},
			},
			record: {
				charlotte: true,
				trigger: {
					player: "phaseDiscardAfter",
				},
				silent: true,
				async content(event, trigger, player) {
					const historys = player.getHistory("lose", evt => {
							return evt?.type == "discard" && evt.getParent("phaseDiscard") == trigger && evt.cards2.length;
						}),
						storage = player.getStorage("jlsg_shemi", { last: 0, draw: 0 });
					let { last: num } = storage;
					storage.last = historys.reduce((sum, evt) => sum + evt.cards2.length, 0);
					if (num < storage.last) {
						player.logSkill("jlsg_shemi");
						if (!player.isDamaged()) {
							await player.gainMaxHp(1);
						}
						storage.draw++;
					}
					player.setStorage("jlsg_shemi", storage, true);
				},
			},
			force: {
				trigger: {
					player: "phaseDiscardEnd",
				},
				filter(event, player) {
					return !event.cards?.length;
				},
				firstDo: true,
				forced: true,
				direct: true,
				async content(event, trigger, player) {
					const next = player.chooseToDiscard([1, Infinity], `###${get.prompt(event.name)}###你可以多弃置任意张牌`),
						{ rewrite } = get.info("jlsg_shemi");
					rewrite(next, player);
					const result = await next.forResult();
					if (result?.bool && result.cards?.length) {
						trigger.cards = result.cards;
					}
				},
			},
		},
	},
	jlsg_jiaohui: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageBegin2" },
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				damage = get.damageEffect(player, event.source ? event.source : player, player, event.nature),
				draw = get.effect(player, { name: "draw" }, player, player);
			if (damage < 0) {
				const num = player.countCards("h");
				return (draw > 0 && num + 1 == player.getHp()) || num - 1 == player.getHp();
			}
			return draw > 0 && !jlsgAi.aiNeedDefend(player);
		},
		async content(event, trigger, player) {
			let result;
			if (player.hasDiscardableCards(player, "he")) {
				result = await player.chooseToDiscard({
					prompt: `${get.translation(event.name)}"请弃置一张牌`,
					position: "he",
					ai(card) {
						const { check } = get.event();
						if (!check) {
							return 0;
						}
						return get.position(card) == "e" ? 0 : 8 - get.value(card);
					},
					check: player.countCards("h") - 1 === player.getHp(),
				});
			}
			if (!result?.bool || !result.cards?.length) {
				await player.draw({ num: 1 });
			}
			if (player.countCards("h") === player.getHp()) {
				trigger.num--;
			}
		},
		ai: {
			maixie: true,
			maixie_defend: true,
		},
	},
	jlsg_wengua: {
		audio: "ext:极略/audio/skill:2",
		global: "jlsg_wengua_global",
		subSkill: {
			global: {
				audio: "jlsg_wengua",
				trigger: { player: "phaseZhunbeiBegin" },
				filter(event, player) {
					return game.hasPlayer(c => c.hasSkill("jlsg_wengua"));
				},
				async cost(event, trigger, player) {
					const targets = game.filterPlayer(current => current.hasSkill("jlsg_wengua"));
					event.result = await player
						.chooseCardTarget({
							prompt: get.prompt(event.skill),
							prompt2: "选择一名角色，交给其一张牌",
							position: "he",
							ai1: get.unuseful3,
							selectTarget: targets.length == 1 ? -1 : 1,
							filterTarget(card, player, target) {
								return target.hasSkill("jlsg_wengua");
							},
							ai2(target) {
								const [card] = ui.selected.cards;
								if (!card) {
									return 0;
								}
								let black = get.color(card) == "black" ? 3 : 0;
								if (!target.hasSkill("jlsg_fuzhu")) {
									black = 0;
								}
								return (black + get.value(card, target)) * get.attitude(get.player(), target);
							},
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const {
						targets: [target],
						cards: [card],
					} = event;
					await player.give(card, target);
					const result = await target
						.chooseCard({
							prompt: `###${get.prompt("jlsg_wengua")}###将一张牌置于牌堆底，然后${target == player ? "" : `和${get.translation(player)}`}摸一张牌`,
							position: "he",
							ai(card) {
								const { player, att } = get.event();
								let value = -lib.jlsg.ai.aiSelfDiscardScore(card, get.owner(card) || player) + 5;
								if (att > 0) {
									value += 8;
								}
								if (player.hasSkill("jlsg_fuzhu")) {
									value += get.color(card) == "black" ? 3 : -1;
								}
								return value;
							},
							att: get.attitude(target, player),
						})
						.forResult();
					if (result?.bool && result.cards?.length) {
						if (player == target) {
							player.logSkill("jlsg_wengua");
						}
						await target.lose({ cards: result.cards, position: ui.cardPile });
						game.log(target, "将一张牌置于牌堆底");
						game.broadcastAll(function (player) {
							let cardx = ui.create.card();
							cardx.classList.add("infohidden");
							cardx.classList.add("infoflip");
							player.$throw(cardx, 1000, "nobroadcast");
						}, target);
						await game.delay();
						game.log(target, "将得到的牌置于牌堆底");
						if (ui.cardPile.childElementCount === 1 || player === target) {
							await player.draw();
						} else {
							await game.asyncDraw([player, target], null, null);
						}
					}
				},
			},
		},
	},
	jlsg_fuzhu: {
		limited: true,
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filterTarget(card, player, target) {
			return player != target;
		},
		skillAnimation: true,
		animationColor: "wood",
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const target = event.target;
			while (ui.cardPile.lastChild && target?.isIn()) {
				const [card] = get.bottomCards(1, true);
				await player.showCards(card);
				if (get.color(card, false) == "black") {
					const sha = get.autoViewAs({ name: "sha" }, [card]);
					if (player.canUse(sha, target, false, false)) {
						await player.useCard({ card: sha, cards: [card], targets: [target], addCount: false });
						continue;
					}
				}
				break;
			}
		},
		result: {
			target(player, target) {
				return -game.roundNumber;
			},
		},
	},
	jlsg_yinyuan: {
		intro: {
			content: "已对$发动过【姻缘】",
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					ai(target) {
						const { player, gianEff } = get.event(),
							jlsgAi = lib.jlsg.ai;
						let eff = jlsgAi.aiTargetScore(player, target, "support") + jlsgAi.aiSupportScore(player, target, "draw");
						if (!player.hasStorage("jlsg_yinyuan", target)) {
							eff += gianEff;
						}
						return eff;
					},
					gianEff: get.effect(player, { name: "draw" }, player, player),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			let card = get.cardPile2(c => c.suit == "heart");
			if (card) {
				await target.gain({ cards: [card], animate: "draw2" });
			}
			if (!player.hasStorage(event.name, target)) {
				player.markAuto(event.name, [target]);
				card = get.cardPile2(c => c.suit == "heart");
				if (card) {
					await player.gain({ cards: [card], animate: "draw2" });
				}
			}
		},
	},
	jlsg_konghou: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCard" },
		filter(event, player) {
			if (event.all_excluded || event.player == player || !event.player.isPhaseUsing() || !player.hasDiscardableCards(player, "he")) {
				return false;
			}
			let phaseUse = event.getParent("phaseUse");
			if (phaseUse.name != "phaseUse" || phaseUse.player != event.player) {
				return false;
			}
			const historys = event.player.getHistory("useCard", e => e.getParent("phaseUse") == phaseUse);
			return (historys[0] == event && get.type(event.card) == "trick") || (historys[1] == event && get.type(event.card) == "basic");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt(event.skill, trigger.player),
					prompt2: `弃置一张牌，令${get.translation(trigger.card)}无效`,
					ai(card) {
						return get.event().goon / 1.4 + lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) - 5;
					},
					chooseonly: true,
					goon: (function () {
						if (!trigger.targets.length) {
							return -get.attitude(player, trigger.player);
						}
						return trigger.targets.reduce((sum, target) => sum + get.effect(target, trigger.card, trigger.player, player), 0);
					})(),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			game.log(trigger.card, "被无效了");
			trigger.targets.length = 0;
			trigger.all_excluded = true;
		},
	},
	jlsg_zhidi: {
		intro: {
			content(storage, player, skill) {
				return (
					"已经获得效果: " +
					storage
						.sort()
						.map(i => get.cnNumber(i, true))
						.join("、")
				);
			},
			markcount(storage, player, skill) {
				return storage.length;
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return ["1", "2", "3", "4"].some(i => !player.hasStorage("jlsg_zhidi", i));
		},
		forced: true,
		async content(event, trigger, player) {
			const storage = player.getStorage(event.name),
				candidates = ["1", "2", "3", "4"].filter(i => !storage.includes(i));
			const candidate = candidates.randomGet();
			storage.add(candidate);
			player.setStorage(event.name, storage, true);
			game.log(player, `获得了〖制敌〗效果${get.cnNumber(candidate, true)}`);
			player.addSkill(`${event.name}_buff`);
		},
		subSkill: {
			buff: {
				sub: true,
				sourceSkill: "jlsg_zhidi",
				audio: "jlsg_zhidi",
				mod: {
					targetInRange(card, player) {
						if (card.name == "sha" && player.hasStorage("jlsg_zhidi", "3")) {
							return true;
						}
					},
					cardUsable(card, player, num) {
						if (card.name == "sha" && player.hasStorage("jlsg_zhidi", "3")) {
							return num + player.getStorage("jlsg_zhidi").length;
						}
					},
					selectTarget(card, player, range) {
						if (!player.hasStorage("jlsg_zhidi", "4")) {
							return;
						}
						if (card?.name != "sha" || range[1] == -1) {
							return;
						}
						range[1] += player.getStorage("jlsg_zhidi").length;
					},
				},
				trigger: {
					player: "useCard",
					source: "damageSource",
				},
				filter(event, player) {
					if (event.card?.name != "sha") {
						return false;
					}
					if (event.name == "damage") {
						return player.hasStorage("jlsg_zhidi", "1");
					}
					return player.hasStorage("jlsg_zhidi", "2");
				},
				forced: true,
				async content(event, trigger, player) {
					if (trigger.name == "damage") {
						await player.draw();
					} else {
						trigger.directHit.addArray(game.players);
					}
				},
				ai: {
					unequip: true,
					unequip_ai: true,
					directHit_ai: true,
					skillTagFilter(player, tag, arg) {
						if (!player.hasStorage("jlsg_zhidi", "2")) {
							return false;
						}
						return arg?.card?.name == "sha";
					},
				},
			},
		},
	},
	jlsg_jijun: {
		audio: "ext:极略/audio/skill:2",
		onremove(player, skill) {
			const cards = player.getExpansions(skill);
			if (cards.length) {
				player.loseToDiscardpile(cards);
			}
		},
		marktext: "军",
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		enable: "phaseUse",
		usable: 1,
		selectCard: [1, 4],
		complexCard: true,
		filterCard(card, player) {
			let suit = get.suit(card);
			for (let i = 0; i < ui.selected.cards.length; i++) {
				if (get.suit(ui.selected.cards[i]) == suit) {
					return false;
				}
			}
			return true;
		},
		check(card) {
			const player = get.player();
			const cards = player.getExpansions("jlsg_jijun").filter(c => c.suit == get.suit(card, player));
			if (cards.length != 0 && cards[0].number > get.number(card, player)) {
				return -1;
			}
			return get.number(card, player) + lib.jlsg.ai.aiSelfDiscardScore(card, player) - 6;
		},
		discard: false,
		lose: false,
		async content(event, trigger, player) {
			const { cards } = event,
				suits = cards.map(card => get.suit(card)).unique(),
				gainCards = player.getExpansions(event.name).filter(c => suits.includes(c.suit));
			const next = player.addToExpansion(player, cards, "give");
			next.gaintag.add(event.name);
			await next;
			if (gainCards.length) {
				await player.gain(gainCards, "gain2");
			}
			const vcards = get.inpileVCardList(info => info[0] == "basic");
			if (vcards?.length) {
				const result = await player
					.chooseButton(["集军", [vcards, "vcard"]])
					.set("filterButton", ({ link: [_, __, name, nature] }, player) => {
						const card = get.autoViewAs({ name, nature }, []);
						return player.hasUseTarget(card, false, false);
					})
					.set("ai", ({ link: [_, __, name, nature] }) => {
						const card = get.autoViewAs({ name, nature }, []);
						const player = get.player();
						return get.attitude(player, get.event().target) < 0 ? -player.getUseValue(card, false, false) : player.getUseValue(card, false, false);
					})
					.forResult();
				if (result?.bool) {
					const card = {
						name: result.links[0][2],
						nature: result.links[0][3],
						isCard: true,
					};
					await player.chooseUseTarget(card, true, false, "nodistance");
				}
			}
		},
		ai: {
			order: 8,
			result: {
				player: 1,
			},
		},
	},
	jlsg_fangtong: {
		audio: "ext:极略/audio/skill:2",
		derivation: ["leiji", "jlsg_zhoufu", "jlsg_shendao", "jlsgsy_biantian"],
		trigger: {
			player: ["addToExpansionAfter", "gainAfter", "phaseJieshuBegin"],
		},
		filter(event, player) {
			let list = get.info("jlsg_fangtong").getValid(player);
			if (event.name == "phaseJieshu") {
				return player.countCards("h") < list.length;
			} else if (event.name == "addToExpansion") {
				if (!event.gaintag.includes("jlsg_jijun")) {
					return false;
				}
			} else {
				let evt = event.getl(player);
				if (!evt?.xs?.length) {
					return false;
				}
			}
			let currentList = player.additionalSkills.jlsg_fangtong || [];
			return currentList.length != list.length;
		},
		forced: true,
		async content(event, trigger, player) {
			let list = get.info(event.name).getValid(player);
			if (trigger.name == "phaseJieshu") {
				await player.drawTo(list.length);
			} else {
				player.removeAdditionalSkill(event.name);
				if (list.length) {
					player.addAdditionalSkill(event.name, list);
				}
			}
		},
		getValid(player) {
			let cnt = player.getExpansions("jlsg_jijun").reduce((a, b) => a + b.number, 0),
				list = this.derivation;
			return list.slice(0, Math.min(4, Math.floor(cnt / 9)));
		},
		ai: {
			result: {
				player: 1,
			},
			combo: "jlsg_jijun",
		},
	},
	jlsg_jinzhi: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			content(storage, player, skill) {
				if (!storage?.length) {
					return "";
				}
				return "本轮使用了" + storage.reduce((a, b) => a + " " + get.translation(b), "");
			},
		},
		hiddenCard(player, name) {
			if (["basic", "trick"].includes(get.type(name)) && lib.inpile.includes(name) && player.countCards("h") && !player.getStorage("jlsg_jinzhi").includes(name) && player.getStorage("jlsg_jinzhi").length < 4) {
				return true;
			}
		},
		enable: "chooseToUse",
		filter(event, player) {
			let hs = player.getCards("h"),
				storage = player.getStorage("jlsg_jinzhi");
			if (!hs.length || storage.length >= 4) {
				return false;
			}
			for (let i of lib.inpile) {
				if (storage.includes(i)) {
					continue;
				}
				let type = get.type2(i);
				if (type != "basic" && type != "trick") {
					continue;
				}
				let cardx = get.autoViewAs({ name: i }, hs);
				if (event.filterCard && typeof event.filterCard == "function") {
					if (event.filterCard(cardx, player, event)) {
						return true;
					}
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				let hs = player.getCards("h"),
					list = [];
				for (let i = 0; i < lib.inpile.length; i++) {
					let name = lib.inpile[i];
					if (player.getStorage("jlsg_jinzhi").includes(name)) {
						continue;
					}
					let cardx = get.autoViewAs({ name: name }, hs);
					if (name == "sha") {
						if (event.filterCard(cardx, player, event)) {
							list.push(["基本", "", "sha"]);
						}
						for (const j of lib.inpile_nature) {
							cardx = get.autoViewAs({ name: "sha", nature: j }, hs);
							if (event.filterCard(cardx, player, event)) {
								list.push(["基本", "", "sha", j]);
							}
						}
					} else if (get.type(name) == "trick" && event.filterCard(cardx, player, event)) {
						list.push(["锦囊", "", name]);
					} else if (get.type(name) == "basic" && event.filterCard(cardx, player, event)) {
						list.push(["基本", "", name]);
					}
				}
				return ui.create.dialog("锦织", [list, "vcard"]);
			},
			filter(button, player) {
				return get.event().getParent().filterCard({ name: button.link[2] }, player, get.event().getParent());
			},
			check(button) {
				const player = get.player();
				const storage = player.getStorage("jlsg_jinzhi");
				if (player.countCards("h", button.link[2]) > 0 && storage.length < player.countCards("h")) {
					return 0;
				}
				if (["wugu", "zhulu_card"].includes(button.link[2])) {
					return 0;
				}
				let effect = player.getUseValue({
					name: button.link[2],
					nature: button.link[3],
				});
				if (get.tag({ name: button.link[2] }, "draw")) {
					effect += 2;
				}
				return effect;
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_jinzhi_backup"));
				backup.viewAs = {
					name: links[0][2],
					nature: links[0][3],
				};
				return backup;
			},
			prompt(links, player) {
				let card = get.translation({ name: links[0][2], nature: links[0][3] });
				let str = "将所有手牌当做" + card + "使用";
				if (player.getStorage("jlsg_jinzhi").length) {
					str += `，然后摸${get.cnNumber(player.getStorage("jlsg_jinzhi").length)}张牌`;
				}
				return str;
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_jinzhi",
				selectCard: -1,
				filterCard: lib.filter.all,
				ignoreMod: true,
				popname: true,
				async precontent(event, _, player) {
					const hs = player.getCards("h");
					event.result.cards = hs;
					event.result.card = get.autoViewAs({ ...event.result.card, cards: hs }, hs);
					player.addTempSkill("jlsg_jinzhi_effect", "roundStart");
					player.markAuto("jlsg_jinzhi", [event.result.card.name]);
				},
			},
			effect: {
				charlotte: true,
				onremove: ["jlsg_jinzhi"],
				trigger: { player: ["useCardAfter", "respondAfter"] },
				forced: true,
				popup: false,
				filter(event, player) {
					return event.skill == "jlsg_jinzhi_backup";
				},
				async content(event, trigger, player) {
					let num = player.storage.jlsg_jinzhi?.length || 0;
					if (num > 0) {
						await player.draw({ num });
					}
				},
			},
		},
		ai: {
			order: 0.5,
			respondShan: true,
			respondSha: true,
			skillTagFilter(player, tag, arg) {
				if (arg && arg.name && player.getStorage("jlsg_jinzhi").includes(arg.name)) {
					return false;
				}
				return player.countCards("h") && player.getStorage("jlsg_jinzhi").length < 4;
			},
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
	jlsg_yuyou: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "gainAfter",
			global: "loseAsyncAfter",
		},
		forced: true,
		filter(event, player) {
			if (!event.getg?.(player)) {
				return false;
			}
			const cards = event.getg(player);
			return get.itemtype(cards) == "cards" && cards.length > 1;
		},
		async content(event, trigger, player) {
			const cards = trigger.getg(player).slice();
			const chooseCard = await player
				.chooseCard("鱼忧：选择一张牌保留", true)
				.set("filterCard", (card, player) => get.event().cardx?.includes(card))
				.set("ai", card => lib.jlsg.ai.aiSelfDiscardScore(card, get.player()))
				.set("cardx", cards)
				.forResult();
			if (chooseCard.bool) {
				cards.remove(chooseCard.cards[0]);
				await player.discard(cards);
			}
			if (!cards.length || !game.hasPlayer(p => p.hasSex("male"))) {
				return;
			}
			const chooseTarget = await player
				.chooseTarget(`###${get.prompt(event.name)}###令一名男性角色弃置牌或失去体力`)
				.set("filterTarget", (_, player, target) => target.hasSex("male"))
				.set("ai", target => {
					const player = get.player();
					return lib.jlsg.ai.aiTargetScore(player, target, "attack") + lib.jlsg.ai.aiCardsValue(target.getCards("he"), player) * 0.2;
				})
				.forResult();
			if (!chooseTarget.bool || !chooseTarget.targets) {
				return;
			}
			const {
				targets: [target],
			} = chooseTarget;
			player.line(target);
			if (!["nei", "rYe", "bYe"].includes(player.identity) && target.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			const result = await target
				.chooseToDiscard("he", `弃置${get.cnNumber(cards.length)}张牌，或者失去1点体力`, [cards.length, cards.length])
				.set("eff", (get.effect(target, { name: "losehp" }, target, target) * 3) / cards.length)
				.set("ai", c => get.unuseful(c) - get.event().eff)
				.forResult();
			if (!result.bool) {
				await target.loseHp(1);
			}
		},
	},
	jlsg_huituo: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["phaseZhunbeiBegin"] },
		filter(event, player) {
			return player
				.getStorage(
					event.skill,
					Array.from({ length: 4 }, () => true)
				)
				.some(i => i === true);
		},
		async cost(event, trigger, player) {
			const storage = player.getStorage(
				event.skill,
				Array.from({ length: 4 }, () => true)
			);
			let choiceList = [`令一名角色回复体力至全场唯一最多`, `令一名角色摸牌至全场唯一最多`, `选择一名角色，系统为该角色的每个空装备栏选择一张装备牌，然后该角色使用之`, `令其他一名角色获得技能〖恢拓〗`];
			if (game.filterPlayer().every(current => current.hasSkill(event.skill, null, false, false))) {
				choiceList = choiceList.slice(0, -1);
			}
			let list = choiceList.filter((v, i) => storage[i]);
			if (!list.length) {
				return;
			}
			let choiseTarget,
				target1,
				eff = [null, 0];
			for (let i of list) {
				switch (choiceList.indexOf(i)) {
					case 0:
						target1 = game.findPlayer(current => current.isMaxHp());
						for (let current of game.filterPlayer()) {
							if (current.hp == target1.hp) {
								continue;
							}
							let currentEff = get.recoverEffect(current, player, player);
							if (currentEff > eff[1]) {
								choiseTarget = current;
								eff = [0, currentEff];
							}
						}
						break;
					case 1:
						target1 = game.findPlayer(current => current.isMaxHandcard());
						for (let current of game.filterPlayer()) {
							if (current.countCards("h") == target1.countCards("h")) {
								continue;
							}
							let currentEff = get.effect(current, { name: "draw" }, player, player);
							if (currentEff > eff[1]) {
								choiseTarget = current;
								eff = [1, currentEff];
							}
						}
						break;
					case 2:
						for (let current of game.filterPlayer()) {
							const emptySlots = Array.from({ length: 5 }, (v, i) => i + 1).reduce((sum, type) => sum + current.countEmptySlot(type), 0);
							if (emptySlots == 0) {
								continue;
							}
							let currentEff = get.attitude(player, current) * emptySlots;
							if (currentEff > eff[1]) {
								choiseTarget = current;
								eff = [2, currentEff];
							}
						}
						break;
					case 3:
						for (let current of game.filterPlayer()) {
							if (current.hasSkill(event.skill, null, false, false)) {
								continue;
							}
							let currentEff = get.attitude(player, current) > 1 ? get.attitude(player, current) * 3 : 0;
							if (currentEff > eff[1]) {
								choiseTarget = current;
								eff = [3, currentEff];
							}
						}
						break;
				}
			}
			const result1 = await player
				.chooseTarget(get.prompt(event.skill))
				.set("prompt2", list.map((v, i) => `${i + 1}.${v}`).join("<br>"))
				.set("filterTarget", (_, player, target) => {
					const choice = get.event().choice;
					if (choice.length == 1 && choice[0].includes("恢拓")) {
						return !target.hasSkill("jlsg_huituo", null, false, false);
					}
					return true;
				})
				.set("ai", target => target == get.event().choiseTarget)
				.set("choice", list)
				.set("choiseTarget", choiseTarget)
				.forResult();
			if (!result1?.bool || !result1?.targets?.length) {
				return;
			}
			const {
					targets: [target],
				} = result1,
				[choice] = eff;
			choiceList = [`令${get.translation(target)}回复体力至全场唯一最多`, `令${get.translation(target)}摸牌至全场唯一最多`, `系统为${get.translation(target)}的每个空装备栏选择一张装备牌，然后其使用之`, `令${get.translation(target)}获得技能〖恢拓〗`];
			if (target.hasSkill(event.skill, null, false, false)) {
				choiceList = choiceList.slice(0, -1);
			}
			list = choiceList.filter((v, i) => storage[i]);
			const result2 = await player
				.chooseControlList(list, true)
				.set("ai", () => get.event().choice ?? 0)
				.set(
					"choice",
					(function () {
						const num = list.indexOf(choiceList[choice]);
						return num > -1 ? num : undefined;
					})()
				)
				.forResult();
			const num = choiceList.indexOf(list[result2?.index]);
			event.result = {
				bool: num > -1,
				targets: result1.targets,
				cost_data: { choice: num },
			};
		},
		async content(event, trigger, player) {
			const {
				cost_data: { choice },
				targets: [target],
			} = event;
			const storage = player.getStorage(
				event.name,
				Array.from({ length: 4 }, () => true)
			);
			storage[choice] = false;
			player.setStorage(event.name, storage, true);
			switch (choice) {
				case 0:
					await target.recoverTo(game.findPlayer(current => current.isMaxHp())?.hp + 1);
					break;
				case 1:
					await target.drawTo(game.findPlayer(current => current.isMaxHandcard())?.countCards("h") + 1);
					break;
				case 2: {
					let num = 0;
					while (num < 5) {
						num++;
						if (!target.hasEmptySlot(num)) {
							continue;
						}
						const card = get.cardPile(function (card) {
							return get.subtype(card) == "equip" + num && target.canUse(card, target);
						});
						if (card) {
							await target.chooseUseTarget(card, true, "nopopup");
						}
					}
					break;
				}
				case 3:
					await target.addSkills("jlsg_huituo");
					break;
			}
		},
	},
	jlsg_xingshuai: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageEnd" },
		filter(event, player) {
			return event.source && event.source !== player;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget: lib.filter.notMe,
					ai(target) {
						const player = get.player();
						let eff = lib.jlsg.ai.aiTargetScore(player, target, target.isTurnedOver() ? "support" : "disrupt");
						if (get.attitude(player, target) > 0) {
							eff += 2;
							if (target.isTurnedOver() && !target.hasSkillTag("noturn")) {
								eff += 3;
							}
						} else {
							eff += 1;
							if (!target.isTurnedOver() && !target.hasSkillTag("noturn")) {
								eff += 5;
							}
						}
						return eff;
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			const result = await target
				.chooseBool({
					prompt: `###是否翻面？###否则${get.translation(player)}在此回合结束后进行一个额外的回合`,
					ai(event, player) {
						return get.event().choice;
					},
					choice: (function () {
						if (get.attitude(target, player) >= 0) {
							return target.isTurnedOver() && _status.currentPhase != target;
						}
						return target.isTurnedOver() || _status.currentPhase == target || target.hp <= 2 || player.countCards("h") >= 4;
					})(),
				})
				.forResult();
			if (result?.bool) {
				if (!target.isTurnedOver() && target.ai.shown > player.ai.shown) {
					target.addExpose(0.3);
				}
				await target.turnOver();
			} else {
				player.insertPhase();
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			maixie_defend: true,
		},
	},
	jlsg_zhanjue: {
		audio: "ext:极略/audio/skill:2",
		group: ["zhanjue", "zhanjue4"],
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			const evt = event.getl(player);
			if (evt?.player != player) {
				return false;
			}
			if (evt.hs?.length > 0 && !player.hasCards("h")) {
				return true;
			} else if (evt.es?.length > 0) {
				return !player.hasCards("e") || (event.name == "equip" && !player.hasCards("e", c => c != event.card));
			} else if (evt.js?.length > 0 && !player.hasCards("j")) {
				return true;
			}
			return false;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "对一名角色造成1点伤害",
					ai(target) {
						return get.damageEffect(target, get.player(), get.player());
					},
				})
				.forResult();
		},
		async content(event, trigger, plyaer) {
			await event.targets[0].damage();
		},
	},
	jlsg_yanzhu: {
		intro: {
			content: "mark",
			name2: "宴诛",
		},
		audio: "ext:极略/audio/skill:2",
		usable: 3,
		enable: "phaseUse",
		filterTarget: lib.filter.all,
		async content(event, trigger, player) {
			const target = event.target;
			target.addMark(event.name);
			let cnt1 = target.countMark(event.name);
			let cnt2 = game.countPlayer(p => p.countMark(event.name) == cnt1);
			switch (cnt1) {
				case 1:
					await target.draw({ num: cnt2 });
					break;
				case 2:
					await target.chooseToDiscard({ position: "he", selectCard: [cnt2, cnt2], forced: true });
					break;
				case 3:
					await target.damage({ num: cnt2 });
					break;
			}
		},
		ai: {
			order: 4,
			result: {
				target(player, target) {
					const cnt = target.countMark("jlsg_yanzhu"),
						jlsgAi = lib.jlsg.ai;
					if (cnt >= 3) {
						return jlsgAi.aiDamageScore(player, target, 2) + jlsgAi.aiTargetScore(player, target, "attack") * 0.2;
					}
					if (cnt == 0) {
						return jlsgAi.aiSupportScore(player, target, "draw") + jlsgAi.aiTargetScore(player, target, "support") * 0.2;
					}
					return -1.2 * cnt;
				},
			},
		},
	},
	jlsg_xingxue: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "令一名角色摸等同于其拥有“宴诛”标记数的牌，然后其将超出体力上限的牌交给你，并弃置其所有“宴诛”标记。",
					ai(target) {
						const { player } = get.event();
						const att = get.attitude(player, target),
							num = target.countCards("h") + target.countMark("jlsg_yanzhu") - target.maxHp;
						return att * Math.min(target.maxHp, num) + 10 * Math.max(0, num);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.1);
			}
			let num = target.countMark("jlsg_yanzhu");
			if (num > 0) {
				await target.draw({ num });
			}
			num = Math.max(0, Math.min(target.countCards("h") - target.maxHp, target.countGainableCards(player, "h")));
			if (num > 0 && target != player) {
				await target.chooseToGive({
					target: player,
					position: "h",
					selectCard: [num, num],
					forced: true,
				});
			}
			target.clearMark("jlsg_yanzhu");
		},
	},
	jlsg_taoluan: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "useCardToPlayered",
		},
		filter(event, player) {
			if (!event.isFirstTarget) {
				return false;
			} else if (game.hasPlayer(p => p.isDying())) {
				return false;
			}
			const type = get.type(event.card);
			if (!["basic", "trick"].includes(type)) {
				return false;
			} else if (get.info(event.card).notarget) {
				return false;
			} else if (!player.countDiscardableCards(player, "he")) {
				return false;
			}
			return get
				.info("jlsg_taoluan")
				.getPile(player, type)
				.filter(([_, __, name]) => name != event.card.name).length;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt(event.skill),
					prompt2: `你可以弃置一张牌，令${get.translation(trigger.player)}使用的${get.translation(trigger.card)}的牌名改为由你指定的另一张同类型的牌`,
					position: "he",
					ai(card) {
						if (!get.event().check) {
							return 0;
						}
						return get.unuseful3(card);
					},
					chooseonly: true,
					check: (function () {
						const originEff = trigger.targets.reduce((sum, target) => sum + get.effect(target, trigger.card, trigger.player, player), 0);
						const list = get
							.info(event.skill)
							.getPile(player, get.type(trigger.card))
							.filter(([_, __, name]) => name != trigger.card.name);
						return list.some(([_, __, name]) => {
							const vcard = get.autoViewAs({ name, ...trigger.card }, trigger.card.cards);
							const eff = trigger.targets.reduce((sum, target) => sum + get.effect(target, vcard, trigger.player, player), 0);
							return eff > originEff;
						});
					})(),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			const list = get
				.info(event.name)
				.getPile(player, get.type(trigger.card))
				.filter(([_, __, name]) => name != trigger.card.name);
			const result = await player
				.chooseButton({
					createDialog: [`###${get.translation(event.name)}###选择要更改的牌名`, [list, "vcard"]],
					ai({ link: [type, _, name] }) {
						const player = get.player(),
							trigger = get.event().getTrigger();
						const { player: source, card, targets } = trigger;
						const vcard = get.autoViewAs({ name, ...card }, card.cards);
						const eff = targets.reduce((sum, target) => sum + get.effect(target, vcard, source, player), 0);
						if (eff > get.event().originEff) {
							return eff;
						}
						return 0;
					},
					forced: true,
					originEff: trigger.targets.reduce((sum, target) => sum + get.effect(target, trigger.card, trigger.player, player), 0),
				})
				.forResult();
			if (result?.bool && result.links?.length) {
				const name = result.links[0][2];
				player.popup(name);
				game.log(player, "将", trigger.card, "改为", { ...trigger.card, name });
				trigger.card.name = name;
				trigger.effectCount = get.info(trigger.card, false).effectCount || 1;
				trigger.excluded = [];
				trigger.directHit = [];
				trigger.card.storage = {};
				trigger.baseDamage = 1;
				trigger.extraDamage = 0;
				player.addTempSkill("jlsg_taoluan_use", "roundStart");
				player.markAuto("jlsg_taoluan_use", [name]);
			}
		},
		getPile(player, type) {
			const list = get.inpileVCardList(([typex, _, name, nature]) => {
				// 限次按“每种牌名”记录：markAuto 存的是牌名数组，须排除本轮已用过的牌名
				if (typex != type || nature || player.hasStorage("jlsg_taoluan_use", name)) {
					return false;
				}
				const info = get.info({ name });
				return !info.complexSelect && !info.notarget && info.content;
			});
			return list;
		},
		subSkill: {
			use: {
				charlotte: true,
				onremove: true,
				intro: {
					content(storage, player, skill) {
						return "本轮声明了" + storage.reduce((a, b) => a + " " + get.translation(b), "");
					},
				},
			},
		},
	},
	jlsg_shiqiao: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseEnd" },
		filter(event, player) {
			if (!ui.discardPile.childNodes.length) {
				return false;
			}
			return event.player.hasHistory("useCard", evt => evt.card.name == "sha");
		},
		frequent: true,
		async content(event, trigger, player) {
			let cnt = trigger.player.getHistory("useCard", e => e.card.name == "sha").length;
			let cards = Array.from(ui.discardPile.childNodes).randomGets(cnt);
			await player.gain(cards, "gain2");
		},
		ai: {
			threaten: 0.2,
		},
	},
	jlsg_yingge: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			return player.countCards("h");
		},
		async cost(event, trigger, player) {
			const target = trigger.player;
			const num = target.getCardUsable("sha"),
				hs = player.getDiscardableCards(player, "h"),
				att = get.attitude(player, target) / get.attitude(player, player);
			const valueMap = hs.reduce((list, card) => {
				const number = get.number(card);
				let shaCount = (target.countCards("h") * (14 - number)) / 13;
				if (target == player || player.hasSkillTag("viewHandcard", null, target, true)) {
					shaCount = target.countCards("h", c => get.number(c) >= number);
				}
				if (shaCount > number + num) {
					shaCount = number + num;
				}
				let disCount = target.countCards("h") - shaCount;
				let disValue = ((-disCount * att) / 3) * 2;
				if (disCount > target.getHandcardLimit()) {
					disValue += ((-(disCount - target.getHandcardLimit()) * att) / 3) * 2;
				}
				let shaValue = (1 / 3 + att) * shaCount;
				list[number] = disValue + shaValue;
				return list;
			}, {});
			event.result = await player
				.chooseToDiscard(get.prompt2("jlsg_yingge", target))
				.set("ai", function (card) {
					const { player, target, valueMap } = get.event();
					let att = get.attitude(player, target);
					//防止忠臣开局丢主公但主公不知道打谁浪费一张牌，不过这样好像算透（
					if (!game.players.some(current => get.attitude(target, current) < 0) && att > 0) {
						return 0;
					}
					if (att < 0) {
						if (card.number == 13) {
							return 20 - get.value(card) / 10;
						}
						if (target.countCards("h") >= card.number * 10) {
							return 13 - card.number;
						}
					}
					return -get.value(card) / 2 + valueMap[card.number];
				})
				.set("chooseonly", true)
				.set("logSkill", ["jlsg_yingge", target])
				.set("target", target)
				.set("valueMap", valueMap)
				.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			await player.discard(event.cards);
			trigger.player.setStorage("jlsg_yingge_buff", event.cards[0].number, true);
			let cards = [];
			for (let i = 0; i < 3; i++) {
				let card = get.cardPile(card => card.name == "sha" && !cards.includes(card));
				if (card) {
					cards.add(card);
				}
			}
			await trigger.player.gain(cards, "gain2");
			player.setStorage("jlsg_yingge_effect", cards, true);
			trigger.player.addTempSkill("jlsg_yingge_buff", "phaseAfter");
			player.addTempSkill("jlsg_yingge_effect", "phaseAfter");
		},
		subSkill: {
			buff: {
				sub: true,
				sourceSkill: "jlsg_yingge",
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					name: "莺歌",
					content(event, player) {
						return `圣数：<b>${Number(player.storage.jlsg_yingge_buff)}`;
					},
				},
				mod: {
					cardUsable(card, player, num) {
						let number = get.number(card, false);
						if (number >= player.storage.jlsg_yingge_buff && card.name == "sha") {
							return Infinity;
						}
					},
					targetInRange(card, player, target) {
						let num = get.number(card, false);
						if (num >= player.storage.jlsg_yingge_buff && card.name == "sha") {
							return true;
						}
					},
				},
			},
			effect: {
				trigger: {
					player: ["damageBegin"],
				},
				onremove: true,
				filter(event, player) {
					let cards = player.getStorage("jlsg_yingge_effect"),
						card = event.card?.cards;
					return card?.length == 1 && cards.includes(card?.[0]);
				},
				async content(event, trigger, player) {
					trigger.num--;
				},
			},
		},
		ai: {
			expose: 0.1,
			threaten: 0.4,
		},
	},
	jlsg_kuangbi: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		trigger: { global: "useCard2" },
		filter(event, player) {
			const type = get.type(event.card);
			if (!["basic", "trick"].includes(type)) {
				return false;
			}
			const info = get.info(event.card);
			if (info.allowMultiple == false || info.notarget) {
				return false;
			}
			if (info.filterAddedTarget) {
				return false;
			}
			return true;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseBool(`匡弼：是否取消${get.translation(trigger.card)}的所有目标并重新指定任意目标？`)
				.set("ai", (event, player) => {
					const trigger = event.getTrigger();
					const { card, player: source, targets, excluded } = trigger;
					const targetsx = targets.slice();
					targetsx.removeArray(excluded);
					return targetsx.some(target => get.effect_use(target, card, source, player) < 0);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			trigger.targets = [];
			game.log(player, `取消了${get.translation(trigger.card)}的所有目标`);
			const result = await player
				.chooseTarget(true, `请选择${get.translation(trigger.card)}的目标`)
				.set("selectTarget", [0, game.countPlayer()])
				.set("_triggerEvent", trigger)
				.set("ai", target => {
					const player = get.player(),
						trigger = get.event()._triggerEvent;
					return get.effect(target, trigger.card, trigger.player, player) + lib.jlsg.ai.aiTargetScore(player, target, "attack") * 0.1;
				})
				.forResult();
			if (!result?.bool || !result?.targets?.length) {
				return;
			} else {
				result.targets.sortBySeat(trigger.player);
				player.line(result.targets);
				trigger.targets = result.targets;
				game.log(result.targets, "成为了", trigger.card, "的新目标");
			}
		},
		ai: {
			threaten: 4,
		},
	},
	jlsg_taoxi: {
		onremove: true,
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		enable: "phaseUse",
		selectTarget: -1,
		filterTarget: lib.filter.notMe,
		async contentBefore(event, trigger, player) {
			player.addTempSkill("jlsg_taoxi_giveback", ["phaseBeginStart", "phaseAfter", "phaseUseAfter"]);
			player.setStorage(event.skill, new Map(), true);
		},
		async content(event, trigger, player) {
			if (event.target.hasGainableCards(player, "h")) {
				const result = await player
					.gainPlayerCard({
						target: event.target,
						position: "h",
						forced: true,
						gaintag: [event.name],
					})
					.forResult();
				if (result?.bool && result.cards?.length) {
					const storage = player.getStorage(event.name, new Map());
					storage.set(event.target, result.cards);
					player.setStorage(event.name, storage, true);
				}
			}
		},
		subSkill: {
			giveback: {
				charlotte: true,
				onremove: ["jlsg_taoxi"],
				trigger: {
					player: "phaseUseEnd",
				},
				filter(event, player) {
					return player.hasStorage("jlsg_taoxi");
				},
				forced: true,
				async content(event, trigger, player) {
					const storage = player.getStorage("jlsg_taoxi", new Map()),
						hs = player.getCards("h"),
						targets = Array.from(storage.keys()),
						gain_list = [],
						cards = [];
					player.removeStorage("jlsg_taoxi");
					for (const target of targets) {
						const list = (storage.get(target) || [])?.filter(card => hs.includes(card));
						if (list.length) {
							gain_list.push([target, list]);
							cards.addArray(list);
						}
					}
					if (gain_list.length && cards.length) {
						await game
							.loseAsync({
								player,
								cards,
								gain_list,
								animate: "giveAuto",
								giver: player,
							})
							.setContent("gaincardMultiple");
					}
				},
			},
		},
		ai: {
			order: 10,
			result: { player: 1 },
		},
	},
	jlsg_huaibi: {
		onremove(player, skill) {
			const cards = player.getExpansions(skill);
			if (cards.length) {
				player.loseToDiscardpile(cards);
			}
		},
		marktext: "玺",
		intro: {
			content: "expansion",
			markcount(storage, player) {
				return;
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["enterGame", "phaseJieshuBegin"],
			global: "phaseBefore",
		},
		filter(event, player) {
			if (event.name != "phase" && game.phaseNumber != 0) {
				return false;
			}
			return !player.hasExpansions("jlsg_huaibi");
		},
		forced: true,
		async content(event, trigger, player) {
			await player.draw({ num: 2 });
			if (!player.hasCards("h")) {
				return;
			}
			const result = await player
				.chooseCard({
					prompt2: "置于武将牌上作为「玺」",
					forced: true,
					ai(card) {
						const suit = get.suit(card);
						return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) + (get.event().suits.includes(suit) ? 0 : 4);
					},
					suits: [...new Set(player.getExpansions(event.name).map(card => get.suit(card)))],
				})
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				return;
			}
			await player.addToExpansion({
				source: player,
				cards: result.cards,
				animate: "give",
				gaintag: [event.name],
			});
		},
		group: "jlsg_huaibi_effect",
		subSkill: {
			effect: {
				audio: "jlsg_huaibi",
				trigger: { target: "useCardToBefore" },
				filter(event, player) {
					if (event.player == player) {
						return false;
					} else if (event.card.name != "sha" && get.type(event.card) != "trick") {
						return false;
					}
					let expansion = player.getExpansions("jlsg_huaibi");
					let suit = get.suit(event.card);
					return suit && expansion.some(c => c.suit == suit);
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.cancel();
				},
				ai: {
					effect: {
						target(card, player, target) {
							if (!card || player == target) {
								return;
							} else if (card.name != "sha" && get.type(card) != "trick") {
								return;
							}
							let suit = get.suit(card),
								expansion = target.getExpansions("jlsg_huaibi");
							if (suit && expansion.some(c => c.suit == suit)) {
								return "zerotarget";
							}
						},
					},
				},
			},
		},
	},
	jlsg_zhixi: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		enable: "phaseUse",
		filter(event, player) {
			return player.hasExpansions("jlsg_huaibi");
		},
		filterTarget(card, player, target) {
			return target != player;
		},
		async content(event, trigger, player) {
			await player.give(player.getExpansions("jlsg_huaibi"), event.target, true);
			if (player.hasStorage(event.name, event.target)) {
				await event.target.loseHp(1);
			} else {
				await event.target.loseHp(3);
				player.markAuto(event.name, [event.target]);
			}
		},
		ai: {
			order: 2,
			result: {
				player(player, target) {
					if (player.hasSkill("jlsg_huaibi")) {
						return 1;
					}
				},
				target(player, target) {
					let result = get.effect(target, { name: "losehp" }, player, target) / get.attitude(target, target);
					if (player.hasStorage("jlsg_zhixi", target)) {
						return result * 2;
					}
					return result;
				},
			},
		},
	},
	jlsg_caijian: {
		onremove(player, skill) {
			const cards = player.getExpansions(skill);
			if (cards.length) {
				player.loseToDiscardpile(cards);
			}
		},
		marktext: "鉴",
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		trigger: {
			player: "damageEnd",
		},
		getIndex(event) {
			return event.num;
		},
		filter(event, player) {
			if (event?.name !== "damage" && player.hasSkill("jlsg_caijian_used")) {
				return false;
			}
			return game.hasPlayer(current => current.hasCards("he"));
		},
		filterTarget(card, player, target) {
			return target.hasCards("he");
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget(_, player, target) {
						return target.hasCards("he");
					},
					ai(target) {
						const player = get.player();
						return lib.jlsg.ai.aiTargetScore(player, target, "disrupt") + lib.jlsg.ai.aiCardsValue(target.getCards("he"), player) * 0.15;
					},
				})
				.forResult();
		},
		delay: false,
		async content(event, trigger, player) {
			if (trigger?.name === "damage") {
				event.target = event.targets[0];
			} else {
				player.addTempSkill("jlsg_caijian_used", ["phaseUseAfter", "phaseBeginStart", "phaseAfter"]);
			}
			const result = await player
				.choosePlayerCard({
					target: event.target,
					position: "he",
					forced: true,
					ai({ link }) {
						return lib.jlsg.ai.aiCardWeight(link, get.event().target, get.player());
					},
				})
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				return;
			}
			let card = result.cards[0];
			await player.addToExpansion({
				cards: result.cards,
				source: event.target,
				animate: "giveAuto",
				log: true,
				gaintag: [event.name],
			});
			if (
				get.color(card, false) == "black" &&
				!player
					.getExpansions(event.name)
					.filter(cardx => cardx != card)
					.map(card => get.suit(card))
					.includes(card.suit)
			) {
				await event.target.turnOver();
			}
		},
		ai: {
			order: 6,
			maixie: true,
			maixie_hp: true,
			result: {
				player(player, target) {
					if (player.hasSkill("jlsg_zhishix")) {
						return 1;
					}
				},
				target: -1,
			},
		},
		subSkill: {
			used: {
				charlotte: true,
			},
		},
	},
	jlsg_zhishix: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			let suits = new Set(
				player
					.getExpansions("jlsg_caijian")
					.map(c => c.suit)
					.filter(c => c)
			);
			return suits.size >= 3;
		},
		chooseButton: {
			dialog(event, player) {
				return ui.create.dialog("智识", player.getExpansions("jlsg_caijian"), "hidden");
			},
			select: 3,
			filter(button, player) {
				return !ui.selected.buttons.map(c => c.suit).includes(button.suit);
			},
			complexSelect: true,
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_zhishix_backup"));
				backup.cards = links;
				return backup;
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_zhishix",
				selectCard: -1,
				filterCard: lib.filter.none,
				delay: false,
				async content(event, trigger, player) {
					const cards = get.info(event.name).cards;
					await player.loseToDiscardpile({ cards });
					await player.draw(3);
					let list = lib.jlsg.characterList.slice().filter(name => get.character(name, 1) === "wei");
					const currents = game.filterPlayer2();
					for (const current of currents) {
						list.removeArray(get.nameList(current));
					}
					let character = list.randomGet();
					if (!character) {
						player.chat("大魏无人乎？");
						game.log("没有可获得技能的魏将");
						return;
					}
					player.flashAvatar("jlsg_zhishix", character);
					event.character = character;
					await player.addSkills(get.character(event.character).skills);
				},
				ai: {
					order: 10,
				},
			},
		},
		ai: {
			order: 8,
			result: { player: 1 },
		},
	},
	jlsg_anguo: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseDrawBegin2" },
		filter(event, player) {
			return !event.numFixed && event.num > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###安国：是否少摸一张牌并选择一名角色，令其随机使用一张装备牌？###此牌为:武器牌，其摸X张牌（X为此武器牌的攻击范围）；防具或宝物牌，其回复1点体力；坐骑牌,重复此流程。`)
				.set("ai", target => {
					if (get.cardPile(card => get.type(card) == "equip")) {
						const player = get.player();
						return lib.jlsg.ai.aiTargetScore(player, target, "equip") + lib.jlsg.ai.aiSupportScore(player, target, "recover") * 0.5;
					} else {
						return 0;
					}
				})
				.forResult();
		},
		async content(event, trigger, player) {
			--trigger.num;
			let target = event.targets[0],
				subtypes = {},
				noStop = true,
				cards = Array.from(ui.cardPile.childNodes)
					.concat(Array.from(ui.discardPile.childNodes))
					.filter(i => get.type(i, null, false) == "equip")
					.filter(i => ["c", "d"].includes(get.position(i)));
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			for (const i of cards) {
				let subtype = get.subtype(i);
				subtypes[subtype] = subtypes[subtype] || [];
				subtypes[subtype].add(i);
			}
			while (noStop) {
				noStop = false;
				if (!Object.keys(subtypes).length) {
					await game.delayx();
					break;
				}
				let subtype = Object.keys(subtypes)
					.randomSort()
					.find(i => target.isEmpty(i));
				if (!subtype) {
					subtype = Object.keys(subtypes).randomGet();
				}
				let card = subtypes[subtype].randomRemove();
				if (!card) {
					if (!subtypes[subtype].length) {
						delete subtypes[subtype];
					}
					noStop = true;
					continue;
				}
				await target.gain(card, "gain2");
				if (!target.canUse(card, target)) {
					break;
				}
				await target.chooseUseTarget(card, true).set("nopopup", true);
				if (subtype == "equip1") {
					let range = player.getEquipRange([card]);
					if (range > 0) {
						await target.draw(player, range);
					}
				} else if (["equip2", "equip5"].includes(subtype)) {
					await target.recover(player);
				} else {
					noStop = true;
				}
			}
		},
	},
	jlsg_quanxiang: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return !player.hasSkillTag("noCompareSource") && !player.hasSkill("jlsg_quanxiang_block");
		},
		filterTarget(card, player, target) {
			return player.canCompare(target);
		},
		async content(event, trigger, player) {
			const target = event.target;
			const result = await player.chooseToCompare(target).forResult();
			if (result?.bool) {
				if (!target.storage.nohp && target.getHp() > 0) {
					player.addTempSkill("jlsg_quanxiang_block", ["phaseBeginStart", "phaseAfter", "phaseUseAfter"]);
					player.addTempSkill("jlsg_quanxiang_loseHp");
					let evt = target.loseHp(target.getHp());
					player.setStorage("jlsg_quanxiang_loseHp", [target, evt], true);
					await evt;
				}
			} else {
				player.addMark("jlsg_raoshe", 2);
				if (player.countMark("jlsg_raoshe") >= 7) {
					await player.die();
				}
			}
		},
		subSkill: {
			block: { charlotte: true },
			loseHp: {
				charlotte: true,
				onremove: true,
				trigger: { global: "dyingAfter" },
				filter(event, player) {
					const info = player.getStorage("jlsg_quanxiang_loseHp", []);
					if (!info.length || !event.player.isIn()) {
						return false;
					}
					return event.player === info[0] && event.reason === info[1];
				},
				forced: true,
				direct: true,
				async content(event, trigger, player) {
					await trigger.player.recover(trigger.reason.num, player);
					player.addMark("jlsg_raoshe", 1);
					if (player.countMark("jlsg_raoshe") >= 7) {
						await player.die();
					}
				},
			},
		},
		ai: {
			order: 8,
			result: {
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return player.countMark("jlsg_quanxiang") < 3 && jlsgAi.aiCompareWinRate(player, target) >= 0.7 ? jlsgAi.aiDamageScore(player, target, 1) : -1;
				},
			},
		},
	},
	jlsg_raoshe: {
		intro: {
			name: "饶舌",
			content: "mark",
		},
	},
	jlsg_gushe: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "compare",
			target: "compare",
		},
		filter(event, player) {
			return !event.iwhile && player.hasMark("jlsg_raoshe");
		},
		forced: true,
		async content(event, trigger, player) {
			let cnt = player.countMark("jlsg_raoshe");
			game.log(player, `的拼点牌点数+${cnt}`);
			if (player == trigger.player) {
				trigger.num1 += cnt;
				if (trigger.num1 > 13) {
					trigger.num1 = 13;
				}
			} else {
				trigger.num2 += cnt;
				if (trigger.num2 > 13) {
					trigger.num2 = 13;
				}
			}
		},
		group: "jlsg_gushe_zongshi",
		subSkill: {
			zongshi: {
				inherit: "jyzongshi",
				audio: "jlsg_gushe",
				frequent() {
					return get.info("jlsg_gushe_zongshi").check.apply(this, arguments);
				},
			},
		},
	},
	jlsg_jici: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageBegin2" },
		filter(event, player) {
			return event.source && event.source != player && player.canCompare(event.source, false, true);
		},
		check(event, player) {
			const marks = player.countMark("jlsg_raoshe");
			if (marks >= 7) {
				return false;
			}
			if (event.num > 1 || marks < 4) {
				return true;
			}
			// 绕舍标记接近上限时，仅在手牌有较高拼点胜算时冒险
			const guess = lib.jlsg.ai.aiCompareGuess(player, event.source);
			return player.getCards("h").some(card => get.number(card, player) >= guess);
		},
		async content(event, trigger, player) {
			await trigger.source.draw();
			if (!player.canCompare(trigger.source)) {
				return;
			}
			const result = await player.chooseToCompare(trigger.source).forResult();
			if (result?.bool) {
				trigger.cancel();
			} else {
				trigger.num = 1;
				player.addMark("jlsg_raoshe");
				if (player.countMark("jlsg_raoshe") >= 7) {
					await player.die();
				}
			}
		},
	},
	jlsg_hechun: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		selectTarget: -1,
		filterTarget(card, player, target) {
			return target != player;
		},
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			event.targets.sortBySeat();
			const pairs = [];
			for (const target of event.targets) {
				if (!target.countGainableCards(player, "he")) {
					continue;
				}
				const result = await target
					.chooseToGive(true, player, "he", `交给${get.translation(player)}一张牌`)
					.set("target", player)
					.set("filterCard", (card, player) => lib.filter.canBeGained(card, get.event().target, player))
					.set("ai", function (card, cards) {
						let player = get.player();
						let target = get.event().target;
						const jlsgAi = lib.jlsg.ai,
							att = jlsgAi.aiAttitude(player, target),
							color = get.color(card, player);
						let num = -3 * get.value(card, player) + att * get.value(card, target);
						if (color == "black") {
							num += att * jlsgAi.aiDamageScore(player, target);
						} else if (color == "red") {
							num += att * jlsgAi.aiSupportScore(player, target, "recover", 1);
						}
						return num;
					})
					.forResult();
				pairs.add([target, get.color(result.cards[0], target)]);
			}
			for (const pair of pairs) {
				const [target, color] = pair;
				if (!color) {
					continue;
				}
				const result = await player
					.chooseBool(`是否令${get.translation(target)}${color == "red" ? "回复" : "失去"}1点体力？`)
					.set("ai", (event, player) => {
						const jlsgAi = lib.jlsg.ai;
						return get.event().color == "red" ? jlsgAi.aiSupportScore(player, target, "recover") > 0 : jlsgAi.aiDamageScore(player, target) > 0;
					})
					.set("color", color)
					.forResult();
				if (result?.bool) {
					player.line(target, "green");
					await target[color == "red" ? "recover" : "loseHp"]();
				}
				if (!event.isMine() && !event.isOnline()) {
					await game.delayx();
				}
			}
		},
		ai: {
			order: 9,
			threaten: 2,
			result: {
				player: 1,
			},
		},
	},
	jlsg_daiyan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseAfter" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt2: get.prompt(event.skill),
					ai(target) {
						const { player } = get.event();
						const storage = player.getStorage("jlsg_daiyan", new Map()),
							jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiTargetScore(player, target, "support") + jlsgAi.aiSupportScore(player, target, "recover", Math.max(0, target.getHp() - (storage.get(target) || 0))) * 0.5;
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (target.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			const storage = player.getStorage(event.name, new Map());
			let cnt = storage.get(target) || 0;
			if (cnt) {
				await target.loseHp(cnt);
			}
			storage.set(target, ++cnt);
			player.setStorage(event.name, storage, true);
			target.insertPhase();
		},
		ai: {
			threaten: 2,
		},
	},
	jlsg_jianying: {
		audio: "ext:极略/audio/skill:2",
		inherit: "dcjianying",
	},
	jlsg_shibei: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "damageEnd",
		},
		usable: 1,
		frequent: "check",
		check(event, player) {
			return get.recoverEffect(player, player, player) > 0;
		},
		async content(event, trigger, player) {
			await player.recover(1);
			trigger[event.name] = true;
			if (!trigger.card || !player.countCards("hs")) {
				return;
			}
			let card = trigger.card;
			if (player.hasUseTarget(get.autoViewAs(card, "unsure"))) {
				game.broadcastAll(card => (lib.skill.jlsg_mozhi_backup.viewAs = card), card);
				const next = player.chooseToUse();
				next.logSkill = event.name;
				next.set("openskilldialog", "矢北：将一张手牌当" + get.translation(card) + "使用");
				next.set("norestore", true);
				next.set("_backupevent", "jlsg_mozhi_backup");
				next.set("custom", {
					add: {},
					replace: { window() {} },
				});
				next.backup("jlsg_mozhi_backup");
				const result = await next.forResult();
				// 描述为“若如此做”（实际将牌使用后）才有后续失去体力
				if (result?.bool) {
					player.addTempSkill("jlsg_shibei_loseHp");
				}
			}
		},
		subSkill: {
			loseHp: {
				audio: "jlsg_shibei",
				trigger: {
					player: "damageEnd",
				},
				filter(event, player) {
					return !event.jlsg_shibei;
				},
				forced: true,
				async content(event, trigger, player) {
					await player.loseHp(1);
				},
			},
		},
	},
	jlsg_kuizhu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		forced: true,
		async content(event, trigger, player) {
			const cntAll = game
					.filterPlayer2(current => {
						if (current == player) {
							return false;
						}
						return current.hasHistory("lose", evt => evt.type == "discard" && evt.cards2.length);
					})
					.reduce((sum, current) => {
						const historys = current.getHistory("lose", evt => evt.type == "discard" && evt.cards2.length);
						return sum + historys.reduce((sum2, evt) => sum2 + evt.cards2.length, 0);
					}, 0),
				cntSelf = player.getHistory("lose", evt => evt.type === "discard" && evt.cards2.length).reduce((sum, evt) => sum + evt.cards2.length, 0);

			if (cntAll <= cntSelf) {
				await player.loseHp();
				await player.draw({ num: game.countPlayer() });
			} else {
				const result = await player
					.chooseTarget({
						prompt2: "对其造成2点伤害",
						ai(target) {
							const { player } = get.event();
							const att = get.attitude(player, target),
								damage = get.damageEffect(target, player, player);
							if (att > 0) {
								return damage / 2;
							}
							return damage;
						},
						forced: true,
					})
					.forResult();
				if (result?.bool && result.targets?.length) {
					const [target] = result.targets;
					if (target.ai.shown > player.ai.shown) {
						player.addExpose(0.2);
					}
					await target.damage({ num: 2 });
				}
			}
		},
	},
	jlsg_chezheng: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["phaseUseAfter"] },
		filter(event, player) {
			if (event._extraPhaseReason || player.getHp() <= 0) {
				return false;
			}
			let evt = event.getParent();
			return evt.name == "phase" && evt.player == player && evt.currentPhase == "phaseUse";
		},
		async cost(event, trigger, player) {
			const list = ["令至多X名角色各弃置一张牌，并各进行一个额外出牌阶段", "令至多X名角色各摸一张牌，并各进行一个额外弃牌阶段"];
			const result = await player
				.chooseControlList({
					prompt: `${get.prompt(event.skill)}（X为你的体力值）`,
					list,
					ai(event, player) {
						const jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiNeedDefend(player) ? 1 : 0;
					},
				})
				.forResult();
			if (!result?.control || result.control == "cancel2") {
				return;
			}
			const prompt2 = list[result.index],
				next = player.chooseTarget({
					prompt: get.prompt(event.name),
					prompt2,
					selectTarget: [1, player.getHp()],
				});
			if (result.index == 0) {
				next.filterTarget = function (card, player, target) {
					return target.hasDiscardableCards(target, "he");
				};
				next.ai = function (target) {
					const player = get.player();
					const att = get.attitude(player, target);
					let eff = 0;
					if (att > 0) {
						eff += target.getCards("h");
					} else {
						eff += 2 - target.getCards("h");
					}
					return get.effect(target, { name: "guohe_copy2" }, target, player) + eff;
				};
			} else {
				next.ai = function (target) {
					const player = get.player();
					const att = get.attitude(player, target);
					let eff = 0;
					if (att > 0) {
						if (target.hasSkillTag("nogain")) {
							return 0;
						}
						eff += 2 - target.needsToDiscard(1);
					} else {
						eff += target.needsToDiscard();
					}
					return get.effect(target, { name: "draw" }, player, player) + eff;
				};
			}
			event.result = await next.forResult();
			if (event.result?.bool) {
				event.result.cost_data = { index: result.index };
			}
		},
		async content(event, trigger, player) {
			const { index } = event.cost_data || {};
			event.targets.sortBySeat(_status.currentPhase);
			let phaseTargets = event.targets;
			if (index == 0) {
				const lose_list = [],
					map = await game.chooseAnyOL(event.targets, get.info(event.name).chooseToDiscard, [player]).forResult();
				if (!map) {
					return;
				}
				for (const target of event.targets) {
					const result = map?.get(target);
					if (result?.bool && result.cards?.length) {
						lose_list.push([target, result.cards]);
					}
				}
				await game.loseAsync({ lose_list }).setContent("discardMultiple");
				// “若如此做”仅对实际弃置牌的角色执行额外出牌阶段
				phaseTargets = lose_list.map(i => i[0]);
			} else {
				await game.asyncDraw(event.targets);
			}
			await Promise.all(phaseTargets.map(target => target[index == 0 ? "phaseUse" : "phaseDiscard"]()));
		},
		chooseToDiscard(current, source, eventId) {
			return current.chooseToDiscard({
				prompt: `${get.translation(source)}对你发动了“掣政”，请弃置一张牌`,
				prompt2: "然后你执行一个额外的出牌阶段",
				position: "he",
				forced: true,
				chooseonly: true,
			});
		},
	},
	jlsg_jueyong: {
		intro: {
			nocount: true,
			content: "limited",
		},
		audio: "ext:极略/audio/skill:2",
		skillAnimation: true,
		limited: true,
		trigger: { source: "damageSource" },
		filter(event, player) {
			if (!event.card || event.card.name != "sha") {
				return false;
			}
			return player.countCards("h") > player.maxHp;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseBool(`###绝勇：是否将体力上限调整至${player.countCards("h")}？###然后将体力回复至体力上限。`)
				.set("ai", (event, player) => {
					const num = player.countCards("h");
					return num - player.maxHp > 1 || (player.hp <= 1 && num >= player.maxHp);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			player.awakenSkill("jlsg_jueyong");
			player.maxHp = player.countCards("h");
			player.update();
			await player.recoverTo(player.maxHp);
			await game.delayx();
		},
	},
	jlsg_choujue: {
		locked: false,
		mod: {
			cardUsable(card) {
				if (get.event().skill == "jlsg_choujue") {
					return Infinity;
				}
				if (card.storage && card.storage.jlsg_choujue) {
					return Infinity;
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		viewAs: {
			name: "sha",
			isCard: true,
			storage: {
				jlsg_choujue: true,
			},
		},
		usable: 1,
		enable: "phaseUse",
		selectCard: -1,
		filterCard() {
			return false;
		},
		async precontent(event, _, player) {
			await player.loseMaxHp(1);
			await player.draw({ num: 1 });
			event.getParent().addCount = false;
		},
		group: "jlsg_choujue_damage",
		subSkill: {
			damage: {
				silent: true,
				locked: false,
				forced: true,
				trigger: { source: "damageBegin2" },
				filter(event, player) {
					return event.card && event.card.storage && event.card.storage.jlsg_choujue;
				},
				async content(event, trigger, player) {
					const skills = [];
					for (const skill of player.skills) {
						let translation = get.skillInfoTranslation(skill, player);
						if (!translation?.length) {
							continue;
						}
						let match = translation.match(/“?出牌阶段限一次/g);
						if (!match || match.every(value => value != "出牌阶段限一次")) {
							continue;
						}
						skills.addArray(game.expandSkills([skill]));
					}
					if (skills.length) {
						player.refreshSkill(skills);
					}
				},
			},
		},
		ai: {
			order: 2.9,
			result: {
				player: -1,
			},
		},
	},
	jlsg_juzhan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			return event.player != player;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				foe = event.player,
				dmg = player.getDamagedHp();
			if (!player.isDamaged() || jlsgAi.aiAttitude(player, foe) >= 0) {
				return false;
			}
			const sha = get.autoViewAs({ name: "sha" }, []),
				lethal = foe.canUse(sha, player, false, false) && player.hp <= 1;
			return dmg >= 2 || (dmg >= 1 && !lethal && (jlsgAi.aiNeedDefend(player) || foe.countCards("h") > player.countCards("h")));
		},
		logTarget: "player",
		async content(event, trigger, player) {
			//🔥佬提供
			if (player.getDamagedHp() > 0) {
				await player.draw(Math.min(player.getDamagedHp(), 5));
			}
			const card = get.autoViewAs({ name: "sha", isCard: true }, []);
			await trigger.player.useCard(card, player, "noai", false);
			if (player.hasHistory("damage", evt => evt.getParent(3) == event) && player.getDamagedHp()) {
				const result = await trigger.player
					.chooseToDiscard(Math.min(5, player.getDamagedHp()), "he")
					.set("prompt", `${get.translation(player)}对你发动了【拒战】，请弃置${player.getDamagedHp()}张牌`)
					.set("prompt2", "否则跳过出牌阶段")
					.set("ai", card => get.value(card) < 6)
					.forResult();
				if (!result.cards || !result.cards[0]) {
					trigger.cancel();
					game.log(trigger.player, "跳过了出牌阶段");
				}
			}
		},
		ai: {
			maixie_hp: true,
		},
	},
	jlsg_zuilun: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		forced: true,
		async content(event, trigger, player) {
			const keys = ["lose", "changeHp", "sourceDamage"],
				map = {
					lose: "摸四张牌",
					changeHp: "失去1点体力",
					sourceDamage: "减一点体力上限",
				},
				filter = {
					lose: evt => evt.type === "discard",
					changeHp: evt => evt.getParent().name === "recover" && evt.player === player,
					sourceDamage: lib.filter.all,
				};
			for (const key of keys) {
				let result;
				if (key !== "changeHp" ? !player.hasHistory(key, filter[key]) : !game.hasGlobalHistory(key, filter[key])) {
					result = { bool: true, targets: [player] };
				} else {
					result = await player
						.chooseTarget({
							prompt: `${get.translation(event.name)}：请选择一名其他角色`,
							prompt2: `令其${map[key]}`,
							filterTarget: lib.filter.notMe,
							ai(target) {
								const { key, player } = get.event(),
									jlsgAi = lib.jlsg.ai;
								return key == "draw" ? jlsgAi.aiTargetScore(player, target, "support") : jlsgAi.aiTargetScore(player, target, "attack");
							},
							forced: true,
						})
						.forResult();
				}
				if (result?.bool && result.targets?.length) {
					const [target] = result.targets;
					if (target != player) {
						player.line(target);
					}
					if (key == "lose") {
						await target.draw({ num: 4 });
					} else if (key == "changeHp") {
						await target.loseHp(1);
					} else {
						await target.loseMaxHp(1);
					}
				}
			}
		},
	},
	jlsg_fuzhi: {
		juexingji: true,
		audio: "ext:极略/audio/skill:2",
		derivation: ["jlsg_yaozhi", "jlsg_xingyun"],
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.hp == 1;
		},
		forced: true,
		animationColor: "thunder",
		skillAnimation: true,
		async content(event, trigger, player) {
			player.awakenSkill("jlsg_fuzhi");
			await player.gainMaxHp(1);
			await player.recover(1);
			await player.changeSkills(["jlsg_yaozhi", "jlsg_xingyun"], ["jlsg_zuilun"]).set("$handle", lib.jlsg.changeSkillsHandle);
		},
	},
	jlsg_jiejun: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCardAfter" },
		filter(event, player) {
			if (!player.hasUsableCard("sha")) {
				return false;
			}
			return event.player != player && _status.currentPhase != player && get.color(event.card, event.player) == "red";
		},
		direct: true,
		async content(event, trigger, player) {
			const next = player.chooseToUse({
				prompt: `截军：是否对${get.translation(trigger.player)}使用一张【杀】？`,
				prompt2: `若此【杀】造成伤害，你获得其所有牌`,
				filterCard(card, player) {
					return get.name(card) == "sha" && lib.filter.filterCard.apply(this, arguments);
				},
				complexTarget: true,
				filterTarget(card, player, target) {
					if (!lib.filter.targetEnabled.apply(this, arguments)) {
						return false;
					}
					if (ui.selected.targets.length) {
						return ui.selected.targets.includes(get.event().preTarget);
					}
					return target == get.event().preTarget;
				},
				ai2(target) {
					if (!ui.selected.cards?.length) {
						return 0;
					}
					const player = get.owner(ui.selected.cards[0]);
					const shaEff = get.effect(target, get.autoViewAs({ name: "sha", isCard: false }, ui.selected.cards), player, player),
						shunshouEff = get.effect(target, { name: "shunshou_copy2" }, player, player);
					return shaEff + shunshouEff;
				},
				filterOk: () => ui.selected.targets.includes(get.event().preTarget),
				logSkill: ["jlsg_jiejun", trigger.player],
				addCount: false,
				preTarget: trigger.player,
			});
			await next;
			let damage = player.hasHistory("sourceDamage", evt => evt.getParent("chooseToUse") == next);
			if (damage && trigger.player.isIn()) {
				const cards = trigger.player.getGainableCards(player, "he");
				if (cards.length) {
					player.gain(trigger.player, cards, "giveAuto");
				}
			}
		},
	},
	jlsg_xiecui: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "damageBegin2" },
		filter(event, player) {
			if (!event.source || event.source !== _status.currentPhase) {
				return false;
			} else if (
				player
					.getDiscardableCards(player, "he")
					.map(c => get.suit(c))
					.unique().length < 2
			) {
				return false;
			}
			return game.getGlobalHistory("everything", evt => evt.name == "damage" && evt.source == event.source).indexOf(event) == 0;
		},
		async cost(event, trigger, player) {
			let cnt = 0;
			if (get.attitude(player, trigger.player) * get.attitude(player, trigger.source) < -4) {
				cnt = trigger.source.getHistory("useCard").length;
			}
			let prompt = `###${get.prompt(event.skill, trigger.source)}###${get.translation(trigger.source)}将对${get.translation(trigger.player)}造成伤害`;
			event.result = await player
				.chooseToDiscard(prompt, "he", 2, card => ui.selected.cards.every(cardx => get.suit(cardx) != get.suit(card)))
				.set("complexCard", true)
				.set("ai", c => get.event().cnt * 4 + lib.jlsg.ai.aiSelfDiscardScore(c, get.player()) - 5)
				.set("logSkill", [event.name, trigger.source])
				.set("chooseonly", true)
				.set("cnt", cnt)
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			const result = await player
				.chooseControl("伤害+1", "伤害-1")
				.set("ai", () => get.event().choice)
				.set("choice", lib.jlsg.ai.aiDamageScore(player, trigger.player, trigger.num) > lib.jlsg.ai.aiDamageScore(player, trigger.source, trigger.num) ? 1 : 0)
				.set("prompt", "撷翠")
				.set("prompt2", "请选择一项")
				.forResult();
			if (!result?.control || result.control == "cancel2") {
				return;
			}
			let cnt = trigger.source.getHistory("useCard").length;
			if (trigger.source.ai.shown > player.ai.shown || trigger.player.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			if (result.control == "伤害+1") {
				game.log(player, "令", trigger.source, "对", trigger.player, "造成的伤害+1");
				trigger.num += 1;
				if (cnt) {
					await trigger.source.draw(cnt, player);
				}
			} else {
				game.log(player, "令", trigger.source, "对", trigger.player, "造成的伤害-1");
				trigger.num -= 1;
				if (cnt) {
					await trigger.source.chooseToDiscard(cnt, "he", true);
				}
			}
		},
	},
	jlsg_youxu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			const num = event.player.getDamagedHp();
			const wugu = get.autoViewAs({ name: "wugu", isCard: num == 0 }, "unsure"),
				tao = get.autoViewAs({ name: "tao", isCard: num == 0 }, "unsure");
			if (!event.player.hasUseTarget(tao) && !event.player.hasUseTarget(wugu)) {
				return false;
			}
			return event.player.countCards("he") >= num;
		},
		async cost(event, trigger, player) {
			const num = trigger.player.getDamagedHp();
			const wugu = get.autoViewAs({ name: "wugu", isCard: num == 0 }, "unsure"),
				tao = get.autoViewAs({ name: "tao", isCard: num == 0 }, "unsure");
			const cards = [wugu, tao].filter(card => trigger.player.hasUseTarget(card));
			let str = `${num == 0 ? `令${get.translation(trigger.player)}视为使用` : `选择${get.translation(trigger.player)}的${get.cnNumber(num)}张牌当作`}一张`,
				str2 = cards.map(card => card.name);
			str += str2.map(card => lib.translate[card]).join("或") + (num == 0 ? "" : "使用");
			let keys = ["effect", "canUse", "effect_use", "getUseValue"],
				value = 0,
				choice,
				next;
			for (const card of cards) {
				let newV = get.info("dcpandi").getUseValue(card, trigger.player, player);
				if (newV > value) {
					value = newV;
					choice = card.name;
				}
				lib.jlsg.ai.clearCache(keys, player);
			}
			if (num == 0) {
				next = player.chooseBool(str).set("ai", (event, player) => get.event().choice);
			} else {
				next = player
					.choosePlayerCard("he", trigger.player, get.prompt("jlsg_youxu", trigger.player))
					.set("prompt2", str)
					.set("selectButton", [num, num])
					.set("target", trigger.player)
					.set("ai", button => {
						const player = get.player(),
							target = get.event().target,
							val = get.buttonValue(button);
						if (player !== target && get.attitude(player, target) > 0) {
							return 1.6 / get.event().selectButton[0] - val;
						}
						return lib.jlsg.ai.aiCardWeight(button.link, target, player);
					})
					.set("filterOk", function () {
						const player = get.player();
						if (_status.connectMode && !player.isAuto) {
							return true;
						} else if (!_status.auto) {
							return true;
						}
						return get.event().choice;
					});
			}
			const result = await next.set("choice", choice).forResult();
			event.result = {
				bool: result.bool,
				targets: [trigger.player],
				cards: result.links ?? [],
				cost_data: {
					choice: choice,
					choiceList: str2,
				},
			};
		},
		async content(event, trigger, player) {
			const {
				cost_data: { choiceList },
			} = event;
			if (choiceList.length == 0) {
				return;
			} else if (choiceList.length == 1) {
				event.cardName = choiceList[0];
			} else {
				let result = await player
					.chooseControl(choiceList)
					.set("prompt", `###请选择一项###${get.translation(trigger.player)}要使用的牌`)
					.set("ai", (event, player) => Math.max(0, get.event().choiceList.indexOf(event.choice)))
					.set("choiceList", choiceList)
					.forResult();
				event.cardName = result.control;
			}
			if (trigger.player.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			const card = get.autoViewAs({ name: event.cardName, isCard: trigger.player.isHealthy() }, event.cards);
			const next = trigger.player
				.chooseUseTarget(true, "noTargetDelay", "nodelayx")
				.set("card", card)
				.set("cards", event.cards)
				.set("oncard", function (c, p) {
					this.noai = true;
				});
			await next;
		},
	},
	jlsg_zhulu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { source: "damageSource" },
		filter(event, player) {
			return event.player.countCards("he");
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return get.attitude(player, event.player) < 0 && (jlsgAi.aiSideCount(player).foe >= 2 || !jlsgAi.aiNeedDefend(player));
		},
		logTarget: "player",
		async content(event, trigger, player) {
			if (trigger.player.ai.shown > player.ai.shown) {
				player.addExpose(0.3);
			}
			const currents = game.filterPlayer(p => p != trigger.player).sortBySeat(),
				gain_list = [],
				cards = [];
			for (const current of currents) {
				const hs = trigger.player.getGainableCards(current, "he", card => !cards.includes(card));
				if (hs.length) {
					let card = hs.randomGet();
					gain_list.push([current, [card]]);
					cards.push(card);
				}
			}
			await game
				.loseAsync({
					player: trigger.player,
					cards,
					gain_list,
					animate: "giveAuto",
				})
				.setContent("gaincardMultiple");
		},
	},
	jlsg_limu: {
		audio: "ext:极略/audio/skill:2",
		mod: {
			cardUsable(card, player) {
				if (player.hasCards("j")) {
					return Infinity;
				}
			},
		},
		enable: "phaseUse",
		discard: false,
		filter(event, player) {
			if (player.hasJudge("lebu")) {
				return false;
			}
			return player.countCards("hes", { suit: "diamond" }) > 0;
		},
		viewAs: { name: "lebu" },
		position: "hes",
		filterCard(card, player, event) {
			return get.suit(card) == "diamond" && player.canAddJudge({ name: "lebu", cards: [card] });
		},
		selectTarget: -1,
		filterTarget(card, player, target) {
			return player == target;
		},
		check(card) {
			return get.number(card) - 4 + lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) - 5;
		},
		async precontent(event, _, player) {
			player
				.when({ player: "useCardAfter" })
				.filter(evt => evt.skill == "jlsg_limu")
				.then(async (evt, trigger, player) => {
					const num = get.number(event.result.card);
					if (typeof num === "number") {
						await player.draw(num);
					}
					await player.recover();
				});
		},
		ai: {
			result: {
				target: 1,
			},
			order: 12,
		},
	},
	jlsg_huaiyi: {
		onremove(player, skill) {
			let cards = player.getExpansions(skill);
			if (cards.length) {
				player.loseToDiscardpile(cards);
			}
		},
		marktext: "异",
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			return player != target && target.countCards("he");
		},
		delay: false,
		async content(event, trigger, player) {
			if (event.target.ai.shown > player.ai.shown) {
				player.addExpose(0.2);
			}
			const result = await player
				.choosePlayerCard({
					prompt: `${get.translation(event.name)}：选择${get.translation(event.target)}一张牌置于武将牌上`,
					target: event.target,
					position: "he",
					forced: true,
				})
				.forResult();
			if (!result?.bool || !result.cards?.length) {
				return;
			}
			await player.addToExpansion({
				cards: result.cards,
				source: event.target,
				animate: "giveAuto",
				log: true,
				gaintag: [event.name],
			});
		},
		group: ["jlsg_huaiyi_draw", "jlsg_huaiyi_jieshu"],
		subSkill: {
			draw: {
				locked: false,
				audio: "jlsg_huaiyi",
				trigger: { player: "phaseDrawBegin2" },
				filter(event, player) {
					return !event.numFixed && player.hasExpansions("jlsg_huaiyi");
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.num += player.countExpansions("jlsg_huaiyi");
				},
			},
			jieshu: {
				locked: false,
				audio: "jlsg_huaiyi",
				trigger: { player: "phaseJieshuBegin" },
				filter(event, player) {
					return player.countExpansions("jlsg_huaiyi") > player.hp;
				},
				forced: true,
				async content(event, trigger, player) {
					event.targets = game.filterPlayer(p => p != player).sortBySeat();
					player.line(event.targets);
					for (const target of event.targets) {
						if (target.isIn()) {
							await target.damage();
						}
					}
					await player.gain({
						source: player,
						cards: player.getExpansions("jlsg_huaiyi"),
						animate: "gain2",
					});
				},
			},
		},
		ai: {
			order: 8,
			result: {
				target: -1,
			},
		},
	},
	jlsg_jiaozhao: {
		audio: "ext:极略/audio/skill:2",
		hiddenCard(player, name) {
			if (!lib.inpile.includes(name)) {
				return false;
			} else if (!player.isPhaseUsing()) {
				return false;
			}
			let type = get.type(name);
			return (type == "basic" || type == "trick") && player.hasCards("h");
		},
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			if (!player.hasCards("h")) {
				return false;
			}
			for (let i of lib.inpile) {
				let type = get.type(i);
				let vcard = get.autoViewAs({ name: i }, "unsure");
				if (["basic", "trick"].includes(type) && game.hasPlayer(p => p != player && player.canUse(vcard, p, false))) {
					return true;
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.inpileVCardList(([type, _, name, nature]) => {
					if (!["basic", "trick"].includes(type)) {
						return false;
					}
					const vcard = get.autoViewAs({ name, nature }, "unsure");
					return game.hasPlayer(current => current != player && player.canUse(vcard, current, false));
				});
				return ui.create.dialog("矫诏", [list, "vcard"]);
			},
			check(button) {
				if (get.event().getParent().type != "phase") {
					return 1;
				}
				const player = get.player(),
					vcard = get.autoViewAs(
						{
							name: button.link[2],
							nature: button.link[3],
						},
						"unsure"
					);
				let eff = game
					.filterPlayer(p => p != player && player.canUse(vcard, p, false))
					.map(p => get.effect(p, vcard, player, player))
					.filter(v => v > 0)
					.reduce((a, b) => a + b, 0);
				return eff;
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_jiaozhao_backup"));
				backup.viewAs = { name: links[0][2], nature: links[0][3] };
				return backup;
			},
			prompt(links, player) {
				return "将一张牌当做" + (get.translation(links[0][3]) || "") + get.translation(links[0][2]) + "使用";
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_jiaozhao",
				position: "h",
				filterCard: lib.filter.all,
				check(card) {
					return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) + 2;
				},
				selectTarget: [1, Infinity],
				filterTarget(card, player, target) {
					return player != target && player.canUse(card, target, false);
				},
				async precontent(event, _, player) {
					event.getParent().addCount = false;
				},
				popname: true,
			},
		},
		ai: {
			order: 1,
			fireAttack: true,
			skillTagFilter(player) {
				if (!player.hasCards("h")) {
					return false;
				}
			},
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
	jlsg_danxin: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageEnd" },
		frequent: true,
		async content(event, trigger, player) {
			await player.draw({ num: 2 });
			if (!player.hasCards("h")) {
				return;
			}
			const list = get.inpileVCardList(([type, _, name, nature]) => {
				if (!["basic", "trick"].includes(type)) {
					return false;
				}
				const vcard = get.autoViewAs({ name, nature }, "unsure");
				return game.hasPlayer(current => current != player && lib.filter.targetEnabled2(vcard, player, current));
			});
			const result = await player
				.chooseButton({
					createDialog: ["矫诏", [list, "vcard"]],
					ai(button) {
						const choice = get.event().choice;
						return choice && button.link[2] === choice[0] && (button.link[3] || true) === (choice[1] || true);
					},
					choice: (function () {
						let choice,
							value = 0;
						for (let link of list) {
							let card = get.autoViewAs({ name: link[2], nature: link[3] }, "unsure");
							let newV = game
								.filterPlayer(p => p != player && lib.filter.targetEnabled2(card, player, p))
								.map(p => get.effect(p, card, player, player))
								.filter(v => v > 0)
								.reduce((a, b) => a + b, 0);
							if (newV > value) {
								choice = [link[2], link[3]];
								value = newV;
							}
						}
						return choice;
					})(),
				})
				.forResult();
			if (!result?.bool || !result.links?.length) {
				return;
			}
			const viewAs = { name: result.links[0][2], nature: result.links[0][3] };
			game.broadcastAll(function (card) {
				lib.skill.jlsg_jiaozhao_backup.viewAs = card;
			}, viewAs);
			const next = player.chooseToUse({
				openskilldialog: `###${get.prompt("jlsg_jiaozhao")}###将一张手牌当${get.translation(viewAs)}使用`,
				position: "h",
				filterCard: lib.filter.all,
				ai1(card) {
					return 12 - get.value(card);
				},
				selectTarget: [1, Infinity],
				filterTarget(card, player, target) {
					card ??= get.event()._get_card;
					return player != target && lib.filter.targetEnabled2(card, player, target);
				},
				ai2(target) {
					let { _get_card: card, player } = get.event();
					if (ui.selected.cards?.length) {
						card = get.autoViewAs(card, ui.selected.cards);
					}
					return get.effect(target, card, player, player);
				},
				norestore: true,
				custom: {
					add: {},
					replace: { window() {} },
				},
				_backupevent: "jlsg_jiaozhao_backup",
				_get_card: get.autoViewAs(viewAs, "unsure"),
			});
			next.backup("jlsg_jiaozhao_backup");
			await next;
		},
		ai: {
			maixie: true,
			maixie_hp: true,
		},
	},
	jlsg_fanghun: {
		locked: false,
		audio: "ext:极略/audio/skill:2",
		enable: ["chooseToUse", "chooseToRespond"],
		filter(event, player) {
			if (event.filterCard(get.autoViewAs({ name: "sha" }, "unsure"), player, event) && player.countCards("hs", "shan")) {
				return true;
			}
			if (event.filterCard(get.autoViewAs({ name: "shan" }, "unsure"), player, event) && player.countCards("hs", "sha")) {
				return true;
			}
			return false;
		},
		position: "hs",
		prompt: "将【杀】/【闪】当作【闪】/【杀】使用或打出，然后获得对方的一张手牌",
		viewAs(cards, player) {
			if (cards.length) {
				let name = false;
				switch (get.name(cards[0], player)) {
					case "sha":
						name = "shan";
						break;
					case "shan":
						name = "sha";
						break;
				}
				if (name) {
					return { name: name };
				}
			}
			return null;
		},
		filterCard(card, player, event) {
			event = event || get.event();
			const filter = event._backup.filterCard;
			const name = get.name(card, player);
			if (name == "sha" && filter({ name: "shan", cards: [card] }, player, event)) {
				return true;
			}
			if (name == "shan" && filter({ name: "sha", cards: [card] }, player, event)) {
				return true;
			}
			return false;
		},
		check: card => lib.jlsg.ai.aiSelfDiscardScore(card, get.player()),
		ai: {
			respondSha: true,
			respondShan: true,
			skillTagFilter(player, tag) {
				let name;
				switch (tag) {
					case "respondSha":
						name = "shan";
						break;
					case "respondShan":
						name = "sha";
						break;
				}
				if (!player.countCards("hs", name)) {
					return false;
				}
			},
			order(item, player) {
				if (player && get.event().type == "phase") {
					return get.order({ name: "sha" }) + 0.3;
				}
				return 10;
			},
			effect: {
				target(card, player, target, current) {
					if (get.tag(card, "respondShan") || get.tag(card, "respondSha")) {
						if (get.attitude(target, player) <= 0) {
							if (current > 0) {
								return;
							}
							if (target.countCards("h") == 0) {
								return 1.6;
							}
							if (target.countCards("h") == 1) {
								return 1.2;
							}
							if (target.countCards("h") == 2) {
								return [0.8, 0.2, 0, -0.2];
							}
							return [0.4, 0.7, 0, -0.7];
						}
					}
				},
			},
		},
		group: ["jlsg_fanghun_cz"],
		subSkill: {
			cz: {
				audio: "jlsg_fanghun",
				trigger: {
					player: ["useCard", "respond"],
				},
				filter(event, player) {
					if (event.card.name != "sha" && event.card.name != "shan") {
						return false;
					}
					if (!event.skill || event.skill != "jlsg_fanghun") {
						return false;
					}
					const target = get.info("chongzhen").logTarget(event, player);
					return target && target.countGainableCards(player, "h") > 0;
				},
				logTarget(event, player) {
					return get.info("chongzhen").logTarget.apply(this, arguments);
				},
				prompt2(event, player) {
					const target = get.info("chongzhen").logTarget(event, player);
					return "获得" + get.translation(target) + "的一张手牌";
				},
				check(event, player) {
					const target = get.info("chongzhen").logTarget.apply(this, arguments);
					return get.effect(target, { name: "shunshou_copy", position: "h" }, player, player) > 0;
				},
				async content(event, trigger, player) {
					const [target] = event.targets;
					await player.gainPlayerCard({ target, position: "h", forced: true });
				},
			},
		},
	},
	jlsg_fuhan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "useCardAfter" },
		usable: 1,
		filter(event) {
			if (!("cards" in event.card) || !event.card.cards.length) {
				return false;
			}
			return !event.card.isCard;
		},
		frequent: true,
		async content(event, trigger, player) {
			const characterlist = lib.jlsg.characterList
				.slice()
				.filter(name => get.character(name, 1) === "shu")
				.randomSort();
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				characterlist.removeArray(get.nameList(current));
			}
			const map = [];
			search: for (const name of characterlist) {
				const skills = get.character(name).skills || [];
				for (const skill of skills) {
					if (lib.jlsg.skillDisabled(skill, player)) {
						continue;
					}
					map.push(name);
					map.push(skill);
					break search;
				}
			}
			if (!map.length) {
				game.log("没有技能了");
				return;
			}
			player.flashAvatar(event.name, map[0]);
			await player.addSkills([map[1]]);
		},
	},
	jlsg_pindi: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return player.countDiscardableCards(player, "h") && game.hasPlayer(p => p != player && !player.getStorage("jlsg_pindi_target").includes(p));
		},
		position: "h",
		filterCard: lib.filter.cardDiscardable,
		check(card) {
			const num = get.player().isTurnedOver() ? 3 : 0;
			return 6 + num + lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) - 5;
		},
		filterTarget(card, player, target) {
			return player != target && !player.getStorage("jlsg_pindi_target").includes(target);
		},
		async content(event, trigger, player) {
			player.addTempSkill("jlsg_pindi_clear", ["phaseUseAfter", "phaseBeginStart", "phaseAfter"]);
			const target = event.target;
			player.markAuto("jlsg_pindi_target", [target]);
			const result = await target
				.judge({
					judge(card) {
						const evt = get.event().getParent("jlsg_pindi"),
							suit = get.suit(card);
						if (get.color(card) == "black") {
							return get.sgn(get.attitude(evt.target, evt.player)) * 3;
						} else if (suit == "heart") {
							return get.sgn(get.attitude(evt.target, evt.player)) * -3;
						}
						return 0;
					},
					judge2(result) {
						if (result.color == "black") {
							return true;
						}
						return false;
					},
				})
				.forResult();
			if (result.color == "black") {
				const result2 = await player
					.chooseControlList({
						list: ["令" + get.translation(target) + "摸三张牌", "令" + get.translation(target) + "弃置三张牌"],
						ai(event, player) {
							return get.attitude(player, event.target) > 0 ? 0 : 1;
						},
						forced: true,
					})
					.forResult();
				if (result2.index == 0) {
					await target.draw({ num: 3, source: player });
				} else if (target.hasDiscardableCards(target, "he")) {
					await target.chooseToDiscard({ position: "he", selectCard: [3, 3], forced: true });
				}
			} else if (result.suit == "heart") {
				await player.turnOver();
			} else if (result.suit == "diamond") {
				await player.draw({ num: 1 });
			}
		},
		subSkill: {
			clear: {
				charlotte: true,
				onremove(player) {
					player.removeStorage("jlsg_pindi_target", true);
				},
			},
		},
		ai: {
			order: 8,
			result: {
				target(player, target) {
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiAttitude(player, target) > 0 ? jlsgAi.aiTargetScore(player, target, "support") : jlsgAi.aiTargetScore(player, target, "disrupt") + (target.countCards("he") >= 3 ? 1 : 0);
				},
			},
		},
	},
	jlsg_faen: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "turnOverEnd" },
		frequent() {
			// 描述为“当一名角色翻面后”，不限定法恩拥有者本人
			return true;
		},
		check(event, player) {
			return get.attitude(player, event.player) > 0;
		},
		async content(event, trigger, player) {
			await trigger.player.draw({ num: 3, source: player });
		},
	},
	jlsg_diaodu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		async cost(event, trigger, player) {
			const hMax = game
					.filterPlayer(p => get.attitude(player, p) < 0)
					.map(p => p.countCards("h"))
					.reduce((a, b) => (a > b ? a : b), -Infinity),
				hMin = game
					.filterPlayer(p => get.attitude(player, p) > 0)
					.map(p => p.countCards("h"))
					.reduce((a, b) => (a < b ? a : b), Infinity),
				eMax = game
					.filterPlayer(p => get.attitude(player, p) < 0)
					.map(p => p.countCards("e"))
					.reduce((a, b) => (a > b ? a : b), -Infinity),
				eMin = game
					.filterPlayer(p => get.attitude(player, p) > 0)
					.map(p => p.countCards("e"))
					.reduce((a, b) => (a < b ? a : b), Infinity);
			let aiRegion,
				aiTargets = [];
			if (isFinite(hMax - hMin) || isFinite(eMax - eMin)) {
				if (!isFinite(hMax - hMin) || (isFinite(eMax - eMin) && hMax - hMin < (eMax - eMin) * 1.2)) {
					aiRegion = "e";
					aiTargets.push(game.filterPlayer(p => get.attitude(player, p) < 0 && p.countCards("e") == eMax).randomGet());
					aiTargets.push(game.filterPlayer(p => get.attitude(player, p) > 0 && p.countCards("e") == eMin).randomGet());
				} else {
					aiRegion = "h";
					aiTargets.push(game.filterPlayer(p => get.attitude(player, p) < 0 && p.countCards("h") == hMax).randomGet());
					aiTargets.push(game.filterPlayer(p => get.attitude(player, p) > 0 && p.countCards("h") == hMin).randomGet());
				}
			}
			const result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					selectTarget: [2, 2],
					filterTarget(card, player, target) {
						if (!ui.selected.targets.length) {
							return true;
						}
						const [targetx] = ui.selected.targets;
						return targetx.hasCards("he") || target.hasCards("he");
					},
					complexTarget: true,
					ai(target) {
						return Number(get.event().aiTargets.includes(target));
					},
					aiTargets,
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				targets: result?.targets?.sortBySeat(_status.currentPhase) || [],
				cost_data: { aiRegion, aiTargets },
			};
		},
		async content(event, trigger, player) {
			const { aiRegion, aiTargets } = event.cost_data;
			let result;
			if (event.targets.every(p => p.countCards("e") == 0)) {
				result = {
					index: 0,
					control: "手牌区",
				};
			} else if (event.targets.every(p => p.countCards("h") == 0)) {
				result = {
					index: 1,
					control: "装备区",
				};
			} else {
				let choice = event.targets.some(target => aiTargets.includes(target)) ? aiRegion : null;
				if (choice == "h") {
					choice = "手牌区";
				} else if (choice == "e") {
					choice = "装备区";
				} else {
					if (Math.sign(get.attitude(player, event.targets[0])) == Math.sign(get.attitude(player, event.targets[1]))) {
						choice = Math.abs(event.targets[0].countCards("h") - event.targets[1].countCards("h")) < Math.abs(event.targets[0].countCards("e") - event.targets[1].countCards("e")) ? 0 : 1;
					} else {
						let diff = event.targets[0].countCards("h") - event.targets[1].countCards("h") + 1.2 * (event.targets[1].countCards("e") - event.targets[0].countCards("e"));
						choice = (diff > 0) ^ (get.attitude(player, event.targets[0]) > get.attitude(player, event.targets[1])) ? 0 : 1;
					}
				}
				result = await player
					.chooseControl({
						prompt2: `令${get.translation(event.targets[0])}与${get.translation(event.targets[1])}交换一个区域内的所有牌`,
						controls: ["手牌区", "装备区"],
						ai(event, player) {
							return get.event().choice ?? 0;
						},
						choice,
					})
					.forResult();
			}
			switch (result.index) {
				case 0:
					await event.targets[0].swapHandcards(event.targets[1]);
					event.diff = Math.abs(event.targets[0].countCards("h") - event.targets[1].countCards("h"));
					break;
				case 1:
					await event.targets[0].swapEquip(event.targets[1]);
					event.diff = Math.abs(event.targets[0].countCards("e") - event.targets[1].countCards("e"));
					break;
			}
			if (Math.sign(get.attitude(player, event.targets[0])) != Math.sign(get.attitude(player, event.targets[1])) && event.targets.some(p => p.ai.shown > player.ai.shown)) {
				player.addExpose(0.2);
			}
			if (event.diff != 0 && player.hasDiscardableCards(player, "he")) {
				await player.chooseToDiscard({ position: "he", selectCard: event.diff, forced: true, ai: card => lib.jlsg.ai.aiSelfDiscardScore(card, player) });
			}
		},
	},
	jlsg_diancai: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		filter(event, player) {
			return (
				game.countPlayer(current => {
					return current.hasHistory("lose", evt => evt.cards2?.length);
				}) >= 2
			);
		},
		async cost(event, trigger, player) {
			const list = {};
			for (let current of game.players) {
				const cnt = current
					.getHistory("lose", evt => evt.cards2.length)
					.map(evt => evt.cards2.length)
					.reduce((sum, num) => sum + num, 0);
				if (cnt > 0) {
					list[current.playerid] = cnt;
				}
			}
			const next = player
				.chooseTarget(2, get.prompt2("jlsg_diancai"))
				.set("filterTarget", (_, player, target) => get.event().list[target.playerid] > 0)
				.set("ai", target => (get.event().choice.includes(target) ? 1 : 0))
				.set(
					"choice",
					(function () {
						let vMax = -Infinity,
							aiTargets = [null, null];
						for (let current1 of game.players) {
							if (get.effect(current1, { name: "draw" }, player, player) <= 0) {
								continue;
							}
							for (let current2 of game.players) {
								if (get.effect(current2, { name: "draw" }, player, player) <= 0) {
									continue;
								}
								let v = list[current1.playerid] + list[current2.playerid];
								if (v > vMax) {
									vMax = v;
									aiTargets = [current1, current2];
								}
							}
						}
						return aiTargets;
					})()
				)
				.set("list", list);
			next.targetprompt2.add(target => {
				const list = get.event().list;
				if (list[target.playerid] < 0) {
					return false;
				}
				return get.cnNumber(list[target.playerid], true);
			});
			event.result = await next.forResult();
			if (event.result?.bool) {
				event.result.targets.sortBySeat();
				let [target1, target2] = event.result.targets;
				event.result.cost_data = { info: {} };
				event.result.cost_data.info[target1.playerid] = list[target2.playerid];
				event.result.cost_data.info[target2.playerid] = list[target1.playerid];
			}
		},
		async content(event, trigger, player) {
			const {
				targets: [target1, target2],
				cost_data: { info },
			} = event;
			await game.asyncDraw([target1, target2], [info[target1.playerid], info[target2.playerid]]);
			if (event.targets.some(target => target.ai.shown > player.ai.shown)) {
				player.addExpose(0.1);
			}
		},
	},
	jlsg_zhendu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		logTarget: "player",
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (event.player == player) {
				return !jlsgAi.aiNeedDefend(player);
			}
			return get.attitude(player, event.player) < 0 && (jlsgAi.aiNeedDefend(player) || event.player.hp <= 2);
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			target.markAuto("jlsg_zhendu_effect", [player]);
			target.addTempSkill("jlsg_zhendu_effect", "phaseAfter");
			if (target != player) {
				await target.loseHp();
			}
		},
		ai: {
			expose: 0.2,
		},
		subSkill: {
			effect: {
				onremove: true,
				mark: true,
				intro: {
					content(storage, player, skill) {
						return `本回合造成伤害+${storage.length}`;
					},
				},
				audio: false,
				trigger: { source: "damageBegin1" },
				filter(event, player) {
					return player.getStorage("jlsg_zhendu_effect").some(p => p != event.player);
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.num += player.getStorage("jlsg_zhendu_effect").filter(p => p != trigger.player).length;
				},
			},
		},
	},
	jlsg_qiluan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseEnd" },
		filter(event, player) {
			return event.player.isIn();
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseTarget({
					prompt: `###${get.prompt(event.skill, trigger.player)}###其视为对你选择的角色使用一张【杀】`,
					filterTarget(card, player, target) {
						return get.event().source?.canUse("sha", target, false);
					},
					ai(target) {
						const { player, source } = get.event(),
							sha = get.autoViewAs({ name: "sha", isCard: true }, []);
						return get.effect(target, sha, source, player);
					},
					source: trigger.player,
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				targets: [trigger.player],
				cost_data: { target: result?.targets?.[0] },
			};
		},
		async content(event, trigger, player) {
			const { target } = event.cost_data;
			await trigger.player.useCard({ name: "sha" }, target, "noai");
			await player.draw({ num: game.getGlobalHistory("changeHp").length });
		},
	},
	jlsg_wurong: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			return player != target && target.countCards("h");
		},
		async content(event, trigger, player) {
			const target = event.target;
			while (true) {
				let result = await player
					.choosePlayerCard({
						target,
						position: "h",
						forced: true,
					})
					.forResult();
				if (!result?.bool || !result.cards?.length) {
					break;
				}
				await target.showCards(result.cards);
				const [card] = result.cards;
				const type = get.type2(card, target);
				// 描述为“弃置一张手牌”，后续 chooseToDiscard 默认也仅手牌区
				if (!player.hasDiscardableCards(player, "h")) {
					break;
				}
				result = await player
					.chooseToDiscard({
						prompt2: `弃置一张非${get.translation(type)}牌对其造成一点伤害，或弃置一张${get.translation(type)}牌并获得${get.translation(card)}`,
						ai(card) {
							const { player, type, att, val, damage } = get.event(),
								type2 = get.type2(card);
							if (att > 0) {
								return 0;
							}
							let val2 = lib.jlsg.ai.aiSelfDiscardScore(card, player) - 5;
							if (type === type2) {
								val2 -= val;
							} else {
								val2 -= damage;
							}
							return -val2;
						},
						att: get.attitude(player, target),
						type,
						val: get.value(card, player),
						damage: get.damageEffect(target, player, player),
					})
					.forResult();
				if (!result?.bool || !result.cards?.length) {
					break;
				}
				const [cardx] = result.cards;
				const type2 = get.type2(cardx);
				if (type !== type2) {
					const undisabledSkill = target.getSkills(null, false);
					result = await player
						.chooseSkill(target, {
							prompt: `选择失效${get.translation(target)}的一项技能`,
							func(info, skill, name) {
								return !info.charlotte && !get.is.locked(skill) && undisabledSkill.includes(skill);
							},
						})
						.forResult();
					if (result?.bool) {
						target.markAuto("jlsg_wurong_restore", [result.skill]);
						target.addTempSkill("jlsg_wurong_restore");
						game.log(target, "的技能", "#g【" + get.translation(result.skill) + "】", "本回合失效了");
					}
					await target.damage();
					break;
				}
				await player.gain({ cards: [card], source: target, animate: "give" });
			}
		},
		subSkill: {
			restore: {
				charlotte: true,
				locked: true,
				init(player, skill) {
					player.addSkillBlocker(skill);
				},
				onremove(player, skill) {
					player.removeSkillBlocker(skill);
				},
				mark: true,
				intro: {
					content(storage, player, skill) {
						return `失效技能：${storage.join("、")}`;
					},
				},
				skillBlocker(skill, player) {
					return player.hasStorage("jlsg_wurong_restore", skill);
				},
			},
		},
		ai: {
			order: 9,
			result: {
				player: 1,
				target: -1,
			},
		},
	},
	jlsg_shanjia: {
		audio: "ext:极略/audio/skill:2",
		mod: {
			globalFrom(from, to, distance) {
				if (from.hasEmptySlot(4)) {
					return distance - 2;
				}
			},
			globalTo(from, to, distance) {
				if (to.hasEmptySlot(3)) {
					return distance + 2;
				}
			},
		},
		forced: true,
		trigger: { player: "useCard" },
		filter(event, player) {
			if (event.card.name == "sha") {
				if (!player.hasEmptySlot(4)) {
					return false;
				}
			} else if (get.type(event.card) != "trick" || ["wuxie", "tiesuo"].includes(event.card.name) || !player.hasEmptySlot(3)) {
				return false;
			}
			return true;
		},
		async content(event, trigger, player) {
			trigger.effectCount += 1;
		},
		ai: {
			effect: {
				target(card, player, target) {
					let subtype = get.subtype(card);
					if (player == target) {
						if ((["equip3", "equip6"].includes(subtype) && target.hasEmptySlot(3)) || (["equip4", "equip6"].includes(subtype) && target.hasEmptySlot(4))) {
							return 0;
						}
					}
				},
			},
		},
	},
	jlsg_jili: {
		locked: false,
		audio: "ext:极略/audio/skill:2",
		mod: {
			aiOrder(player, card, num) {
				if (get.subtype(card) == "equip4" && !get.cardtag(card, "gifts")) {
					return num + 8;
				}
				if (get.type2(card) == "trick") {
					return num / 2;
				}
				if (get.subtype(card) == "equip1" && !get.cardtag(card, "gifts")) {
					const range0 = player.getAttackRange();
					let range = 0;
					const info = get.info(card);
					if (info && info.distance && info.distance.attackFrom) {
						range -= info.distance.attackFrom;
					}
					if (range > range0) {
						return num + 10 + range;
					}
				}
			},
		},
		trigger: {
			player: ["useCardAfter", "respondAfter"],
		},
		filter(event, player) {
			if (get.type2(event.card) == "trick") {
				return false;
			}
			return game.hasPlayer(p => p != player && p.inRangeOf(player) && p.countCards("he"));
		},
		check(event, player) {
			if (player.getHistory("useCard").length <= player.getAttackRange()) {
				return lib.jlsg.ai.aiSideCount(player).foe > 0;
			}
			return (
				game.countPlayer(current => {
					if (current == player || !current.inRangeOf(player) || !current.hasDiscardableCards(current, "he")) {
						return 0;
					}
					return get.sgnAttitude(player, current);
				}) < 0
			);
		},
		logTarget(event, player) {
			return game.filterPlayer(current => current != player && current.inRangeOf(player)).sortBySeat();
		},
		async content(event, trigger, player) {
			event.num = 0;
			for (const target of event.targets) {
				if (target.hasDiscardableCards(target, "he")) {
					await target.randomDiscard();
					event.num++;
				}
			}
			await game.delayex(0.5);
			if (player.getHistory("useCard").length <= player.getAttackRange() && event.num > 0) {
				await player.draw({ num: event.num });
			}
		},
	},
	jlsg_dujin: {
		audio: "ext:极略/audio/skill:2",
		mod: {
			cardUsable(card, player, num) {
				if (card.name == "sha") {
					return Infinity;
				}
			},
			aiOrder(player, card, num) {
				if (!card || card.name !== "sha") {
					return;
				}
				let evt = get.event().getParent("phaseUse");
				if (evt.name == "phaseUse" && !player.hasHistory("useCard", e => e.card.name == "sha" && e.getParent("phaseUse") === evt)) {
					return;
				}
				return num - 10;
			},
		},
		forced: true,
		trigger: {
			player: "useCard",
		},
		filter(event, player) {
			return player.isPhaseUsing() && event.card.name == "sha";
		},
		async content(event, trigger, player) {
			let evt = trigger.getParent("phaseUse");
			if (player.hasHistory("useCard", e => e != trigger && e.card.name == "sha" && e.getParent("phaseUse") === evt)) {
				return;
			}
			trigger.directHit.addArray(game.players);
			trigger.baseDamage += 1;
		},
		group: "jlsg_dujin2",
		ai: {
			directHit_ai: true,
			skillTagFilter(player, tag, arg) {
				if (arg && arg.card && arg.card.name == "sha") {
					let evt = get.event().getParent("phaseUse");
					return evt.name == "phaseUse" && !player.hasHistory("useCard", e => e.card.name == "sha" && e.getParent("phaseUse") === evt);
				}
			},
		},
	},
	jlsg_dujin2: {
		audio: false,
		trigger: {
			player: ["shaMiss", "eventNeutralized"],
		},
		forced: true,
		check: false,
		filter(event, player) {
			if (event.type != "card" || event.card.name != "sha" || !event.target.isIn()) {
				return false;
			}
			return true;
		},
		async content(event, trigger, player) {
			await player.damage({ source: trigger.target });
		},
		ai: {
			neg: true,
		},
	},
	jlsg_sanjue: {
		unique: true,
		init(player, skill) {
			player.setStorage(
				skill,
				{
					card: {},
					map: {},
					given: [],
				},
				true
			);
		},
		onremove: true,
		intro: {
			nocount: true,
			mark(dialog, storage, player, evt, skill) {
				storage ??= player.getStorage(skill, { map: {} });
				const recordSkills = Object.entries(storage.map);
				if (recordSkills && recordSkills.length) {
					if (player == game.me || player.isUnderControl()) {
						dialog.addText(`储备技能数：${recordSkills.map(i => i[1]).flat().length}`);
						dialog.add([recordSkills, get.info(skill).$createButton]);
					} else {
						return "共有" + get.cnNumber(recordSkills.length) + "个储备技能";
					}
				}
			},
		},
		audio: "ext:极略/audio/skill:3",
		onChooseToUse(event) {
			if (game.online) {
				return;
			}
			let buttons = [],
				storage = Object.entries(event.player.getStorage("jlsg_sanjue", {}).map || {});
			if (!storage || !storage.length) {
				return;
			}
			for (let info of storage) {
				if (!info[1].length) {
					continue;
				}
				for (let skill of info[1]) {
					buttons.push([info[0], [skill]]);
				}
			}
			event.set("jlsg_sanjue", buttons);
		},
		enable: "phaseUse",
		direct: true,
		filter(event, player) {
			return event.jlsg_sanjue?.length;
		},
		chooseButton: {
			dialog(event, player) {
				let dialog = ui.create.dialog("三绝：请选择要给予的技能");
				dialog.add([event.jlsg_sanjue, get.info("jlsg_sanjue").$createButton]);
				return dialog;
			},
			check() {
				return true;
			},
			backup(links, player) {
				const [character, [skill]] = links[0],
					backup = get.copy(get.info("jlsg_sanjue_backup"));
				backup.info = [character, skill];
				return backup;
			},
			prompt(links, player) {
				const [name, [skill]] = links[0];
				return `令一名角色获得${get.poptip(skill)}`;
			},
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
			node.link = item;
			node._customintro = function (uiintro, evt) {
				const [character, skills] = node.link;
				const characterInfo = get.character(character);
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

				if (lib.characterTitle[character]) {
					uiintro.addText(get.colorspan(lib.characterTitle[character]));
				}
				for (let i = 0; i < skills.length; i++) {
					if (lib.translate[skills[i] + "_info"]) {
						let translation = lib.translate[skills[i] + "_ab"] || get.translation(skills[i]).slice(0, 2);
						if (lib.skill[skills[i]] && lib.skill[skills[i]].nobracket) {
							uiintro.add('<div><div class="skilln">' + get.translation(skills[i]) + "</div><div>" + get.skillInfoTranslation(skills[i]) + "</div></div>");
						} else {
							uiintro.add('<div><div class="skill">【' + translation + "】</div><div>" + get.skillInfoTranslation(skills[i]) + "</div></div>");
						}
						if (lib.translate[skills[i] + "_append"]) {
							uiintro._place_text = uiintro.add('<div class="text">' + lib.translate[skills[i] + "_append"] + "</div>");
						}
					}
				}
			};
			return node;
		},
		group: "jlsg_sanjue_use",
		subSkill: {
			backup: {
				audio: "jlsg_sanjue",
				filterTarget: () => true,
				selectCard: -1,
				filterCard: () => false,
				async content(event, trigger, player) {
					const target = event.targets[0],
						[character, skill] = get.info(event.name).info,
						storage = player.getStorage("jlsg_sanjue", {
							card: {},
							map: {},
							given: [],
						});
					for (const name in storage.map) {
						if (name == character) {
							storage.map[name].remove(skill);
						}
						if (!storage.map[name].length) {
							delete storage.map[name];
						}
					}
					storage.given.add(skill);
					await target.addSkills(skill);
					target.flashAvatar("jlsg_sanjue", character);
					player.setStorage("jlsg_sanjue", storage, true);
				},
				ai2(target) {
					const event = get.event(),
						player = get.player(),
						skill = get.info("jlsg_sanjue_backup").info[1];
					const info = get.info(skill);
					const negative = info?.ai?.neg,
						att = Math.min(2, Math.max(-2, get.attitude(player, target)));
					if (event.getStepCache("cntSkillsList") === undefined) {
						const targets = get.selectableTargets().concat([target]),
							cntSkillsList = [],
							hsList = [],
							hpList = [];
						for (let targetx of targets) {
							if (get.attitude(player, targetx) <= 0) {
								continue;
							}
							const cntSkills = targetx.getSkills(null, false).length,
								hs = targetx.countCards("h"),
								hp = target.getHp();
							cntSkillsList.add(cntSkills);
							hsList.add(hs);
							hpList.add(hp);
						}
						event.putStepCache(
							"cntSkillsList",
							cntSkillsList.sort((a, b) => b - a)
						);
						event.putStepCache(
							"hsList",
							hsList.sort((a, b) => a - b)
						);
						event.putStepCache(
							"hpList",
							hpList.sort((a, b) => a - b)
						);
					}
					const cntSkills = event.getStepCache("cntSkillsList").indexOf(target.getSkills(null, false)) + 1,
						hs = event.getStepCache("hsList").indexOf(target.countCards("h")) + 1,
						hp = event.getStepCache("hpList").indexOf(target.getHp()) + 1;
					if (att < 0 && negative) {
						return att;
					} else if (att > 0 && !negative) {
						if (info.ai?.combo) {
							const combo = Array.isArray(info.ai.combo) ? info.ai.combo : [info.ai.combo];
							if (combo.every(skill => target.hasSkill(skill, false, false))) {
								return 2 + att * (cntSkills + hs + hp);
							}
						}
						return att * (cntSkills + hs + hp);
					}
					return 0;
				},
			},
			use: {
				audio: "jlsg_sanjue",
				trigger: { player: "useCard" },
				direct: true,
				async content(event, trigger, player) {
					const storage = player.getStorage("jlsg_sanjue", {
						card: {},
						map: {},
						given: [],
					});
					let cardName = trigger.card.name;
					if (cardName == "sha") {
						let nature = get.nature(trigger.card);
						if (nature) {
							cardName = `${nature}_sha`;
						}
					}
					storage.card[cardName] ??= 0;
					storage.card[cardName]++;
					let cnt = storage.card[cardName];
					player.setStorage("jlsg_sanjue", storage, true);
					if (cnt != 1 && cnt != 3) {
						return;
					}
					player.logSkill(event.name);
					await player.draw();
					const characterList = lib.jlsg.characterList
						.slice()
						.filter(name => get.character(name, 1) === "wu")
						.randomSort();
					for (const current of game.filterPlayer2()) {
						characterList.removeArray(get.nameList(current));
					}
					const { map, given } = storage;
					const recordSkills = Object.values(map).flat();
					for (let name of characterList) {
						let skills = get.character(name).skills;
						if (!skills || !skills.length) {
							continue;
						}
						skills = skills.filter(skill => {
							if (given.includes(skill) || recordSkills.includes(skill)) {
								return false;
							}
							return !lib.jlsg.skillDisabled(skill, player);
						});
						skills.removeArray(
							game.filterPlayer().reduce((list, current) => {
								list.addArray(current.getSkills(null, false, false));
								return list;
							}, [])
						);
						if (!skills.length) {
							continue;
						}
						storage.map[name] ??= [];
						storage.map[name].add(skills.randomGet());
						player.setStorage("jlsg_sanjue", storage, true);
						break;
					}
				},
			},
		},
		ai: {
			order(skill, player) {
				const recordSkills = Object.entries(player.getStorage("jlsg_sanjue", {}).map || {});
				if (!recordSkills.length) {
					return 0;
				} else {
					for (const entry of recordSkills) {
						for (const skill of entry[1] || []) {
							const info = get.info(skill);
							if (!info || (info && info.ai && info.ai.neg)) {
								if (game.hasPlayer(c => get.attitude(player, c) < 0)) {
									return 12;
								}
							} else {
								return 12;
							}
						}
					}
				}
				return 8;
			},
			result: {
				player: 1,
			},
			effect: {
				player(card, player) {
					const record = player.getStorage("jlsg_sanjue", {
						card: {},
						map: {},
						given: [],
					}).card;
					let cardName = card.name;
					if (cardName == "sha") {
						let nature = get.nature(card);
						if (nature) {
							cardName = `${nature}_sha`;
						}
					}
					if (!record[cardName] || record[cardName] == 2) {
						return [1, 1];
					}
				},
			},
		},
	},
	jlsg_canshi: {
		marktext: "蚕",
		intro: {
			name: "蚕食",
			name2: "蚕",
			content: "mark",
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["recoverAfter", "gainMaxHpAfter"],
			player: "damageEnd",
		},
		filter(event, player) {
			if (event.name == "damage") {
				return event.source && event.source != player;
			}
			return event.player != player;
		},
		check(event, player) {
			const target = event.name == "damage" ? event.source : event.player,
				jlsgAi = lib.jlsg.ai;
			return jlsgAi.aiAttitude(player, target) < 0 || (player.countCards("h") <= 1 && jlsgAi.aiNeedDefend(player));
		},
		async content(event, trigger, player) {
			let target = trigger.player;
			if (trigger.name == "damage") {
				target = trigger.source;
			}
			target.addMark(event.name);
			await player.draw({ num: 2 });
		},
		global: "jlsg_canshi_debuff",
		subSkill: {
			debuff: {
				mod: {
					maxHandcard(player, num) {
						return num - player.countMark("jlsg_canshi");
					},
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			maixie_defend: true,
		},
	},
	jlsg_xianji: {
		intro: {
			content: "无法作为〖献祭〗的目标",
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			return game.hasPlayer(p => p != player && p.countMark("jlsg_canshi") > p.maxHp && !p.storage.jlsg_xianji);
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt2(event.skill),
					filterTarget(_, player, target) {
						return target != player && target.countMark("jlsg_canshi") > target.maxHp && !target.storage.jlsg_xianji;
					},
					ai(target) {
						return target.getSkills(null, false, false).filter(i => !get.info(i)?.charlotte).length;
					},
				})
				.forResult();
		},
		skillAnimation: true,
		animationColor: "metal",
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			player.markSkill(event.name);
			const [target] = event.targets;
			target.clearMark("jlsg_canshi");
			const targetSkills = target.getSkills(null, false, false).filter(i => !get.info(i)?.charlotte);
			if (targetSkills.length) {
				await player.gainMaxHp(targetSkills.length);
				await player.recover(targetSkills.length);
			}
			const playerSkills = player.getSkills(null, false, false).filter(i => !get.info(i)?.charlotte);
			await player.changeSkills(targetSkills, playerSkills).set("$handle", lib.jlsg.changeSkillsHandle);
			await target.changeSkills(playerSkills, targetSkills).set("$handle", lib.jlsg.changeSkillsHandle);
		},
	},
	jlsg_hanyong: {
		init2(player, skill) {
			player.addExtraEquip(skill, "guanshi", true, player => player.hasEmptySlot(1) && lib.card.guanshi);
			player.addExtraEquip(skill, "tengjia", false, player => player.hasEmptySlot(2) && lib.card.tengjia);
		},
		onremove(player, skill) {
			player.removeExtraEquip(skill);
		},
		audio: "ext:极略/audio/skill:2",
		group: ["jlsg_hanyong_guanshi", "jlsg_hanyong_tengjia1", "jlsg_hanyong_tengjia2", "jlsg_hanyong_tengjia3"],
		subSkill: {
			guanshi: {
				audio: "jlsg_hanyong",
				audioname: false,
				inherit: "guanshi_skill",
				locked: false,
				mod: {
					attackRange(player, num) {
						if (lib.card.guanshi && player.hasEmptySlot(1)) {
							return num - lib.card.guanshi.distance.attackFrom;
						}
					},
				},

				filter(event, player) {
					if (!get.info("guanshi_skill").filter(event, player)) {
						return false;
					}
					if (!player.hasEmptySlot(1)) {
						return false;
					}
					return true;
				},
				get content() {
					let content = get.info("guanshi_skill").content.toString();
					content = get.pureFunctionStr(content).replaceAll("guanshi_skill", "jlsg_hanyong_guanshi");
					content = new Function("return " + content)();
					delete this.content;
					this.content = content;
					return content;
				},
				ai: {
					directHit_ai: true,
					skillTagFilter(player, tag, arg) {
						if (!player.hasEmptySlot(2)) {
							return;
						}
						return get.info("guanshi_skill").ai.skillTagFilter.apply(this, arguments);
					},
					effect: {
						target(card, player, target) {
							if (player == target && get.subtype(card) == "equip2") {
								if (!target.hasEmptySlot(2) && get.equipValue(card) <= 7.5) {
									return 0;
								}
							}
						},
					},
				},
			},
			tengjia1: {
				audio: "jlsg_hanyong",
				audioname: false,
				inherit: "tengjia1",
				equipSkill: true,
				filter(event, player) {
					if (!get.info("tengjia1").filter(event, player)) {
						return false;
					}
					if (!player.hasEmptySlot(2)) {
						return false;
					}
					return true;
				},
				ai: {
					effect: {
						target(card, player, target) {
							if (player == target && get.subtype(card) == "equip2") {
								if (get.equipValue(card) <= 5) {
									return 0;
								}
							}
							if (!target.hasEmptySlot(2)) {
								return;
							}
							return get.info("tengjia1").ai.effect.target.apply(this, arguments);
						},
					},
				},
			},
			tengjia2: {
				inherit: "tengjia2",
				equipSkill: true,
				filter(event, player) {
					if (!get.info("tengjia2").filter(event, player)) {
						return false;
					}
					if (!player.hasEmptySlot(2)) {
						return false;
					}
					return true;
				},
				ai: {
					fireAttack: true,
					skillTagFilter(player, tag, arg) {
						if (!player.hasEmptySlot(2)) {
							return;
						}
						return true;
					},
					effect: {
						target(card, player, target, current) {
							if (!target.hasEmptySlot(2)) {
								return;
							}
							return get.info("tengjia2").ai.effect.target.apply(this, arguments);
						},
					},
				},
			},
			tengjia3: {
				audio: "jlsg_hanyong",
				audioname: false,
				inherit: "tengjia3",
				equipSkill: true,
				filter(event, player) {
					if (!get.info("tengjia3").filter(event, player)) {
						return false;
					}
					if (!player.hasEmptySlot(2)) {
						return false;
					}
					return true;
				},
			},
		},
	},
	jlsg_lingruo: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCardToPlayered",
			target: "useCardToTargeted",
		},
		filter(event, player) {
			if (event.player == event.target) {
				return false;
			}
			return event.card.name == "sha" || get.type(event.card) == "trick";
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			let target = event.target;
			if (event.target == player) {
				target = event.player;
			}
			if (get.attitude(player, target) >= 0) {
				return false;
			}
			return target.countCards("he") < 3 && !target.isDamaged();
		},
		logTarget(event, player) {
			if (event.name == "useCardToPlayered") {
				return event.target;
			}
			return event.player;
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			if (target.countCards("he") > 0 && target.ai.shown > player.ai.shown) {
				player.addExpose(0.1);
			}
			let cnt = ["basic", "trick", "equip"].filter(type => player.countCards("he", { type }) > target.countCards("he", { type })).length;
			while (cnt-- > 0) {
				let choice = Math.floor(event.getRand(cnt) * 3);
				switch (choice) {
					case 0:
						game.log(player, "获得效果：", "#r摸一张牌");
						await player.draw();
						break;
					case 1:
						{
							game.log(player, "获得效果：", "#r随机获得其一张牌");
							let cards = target.getGainableCards(player, "he");
							if (cards.length) {
								await player.gain(target, cards.randomGet(), "giveAuto");
							}
						}
						break;
					case 2:
						{
							game.log(player, "获得效果：", "#r随机弃置其一张牌");
							let cards = target.getDiscardableCards(player, "he");
							if (cards.length) {
								await target.discard(cards.randomGet(), "notBySelf").set("discarder", player);
							}
						}
						break;
				}
			}
		},
		ai: {
			effect: {
				player(card, player, target) {
					if ((card.name != "sha" && get.type(card) != "trick") || !target) {
						return;
					}
					if (player.countCards("h") > target.countCards("h")) {
						return [1, 0.3, 1, -0.3];
					}
				},
				target(card, player, target) {
					if (card.name != "sha" && get.type(card) != "trick") {
						return;
					}
					if (target.countCards("h") > player.countCards("h")) {
						return [1, 0.3, 1, -0.3];
					}
				},
			},
		},
	},
	jlsg_fujian: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2(event.skill), (_, player, target) => player != target && target.countCards("h"))
				.set("ai", target => {
					const player = get.player();
					return lib.jlsg.ai.aiTargetScore(player, target, "disrupt") + lib.jlsg.ai.aiCardsValue(target.getCards("h"), player) * 0.3;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			await player.viewHandcards(target);
			const result = await player.choosePlayerCard(target, "h", true, "visible", ({ link }) => lib.jlsg.ai.aiCardWeight(link, target, get.player())).forResult();
			if (!result?.bool || !result.links?.length) {
				return;
			}
			const storage = player.getStorage(event.name, new Map());
			const info = storage.get(target) || new Map();
			info.set(result.links[0], 0);
			storage.set(target, info);
			player.setStorage(event.name, storage, true);
			player.addSkill("jlsg_fujian_useCard");
		},
		group: "jlsg_fujian_lose",
		subSkill: {
			useCard: {
				charlotte: true,
				trigger: { global: "useCard" },
				filter(event, player) {
					const storage = player.getStorage("jlsg_fujian", new Map());
					return storage.has(event.player);
				},
				silent: true,
				async content(event, trigger, player) {
					const storage = player.getStorage("jlsg_fujian", new Map());
					const info = storage.get(trigger.player);
					// 计数须写回 Map；原写法对解构出的局部 num 自增，恒为 0
					for (const [card, num] of info) {
						info.set(card, num + 1);
					}
					storage.set(trigger.player, info);
					player.setStorage("jlsg_fujian", storage, true);
				},
			},
			lose: {
				audio: "jlsg_fujian",
				charlotte: true,
				trigger: {
					global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				getIndex(event, player) {
					return game.filterPlayer(current => event.getl?.(current)?.cards2?.length).sortBySeat();
				},
				filter(event, player, name, target) {
					const storage = player.getStorage("jlsg_fujian", new Map());
					return target?.isIn() && storage.has(target);
				},
				silent: true,
				async content(event, trigger, player) {
					const target = event.indexedData;
					let evt = trigger.getl(target);
					const cards = evt.cards2;
					if (!cards.length) {
						return;
					}
					const storage = player.getStorage("jlsg_fujian", new Map());
					const info = storage.get(target);
					for (let card of cards) {
						if (info.has(card)) {
							let num = info.get(card);
							info.delete(card);
							player.logSkill("jlsg_fujian", target);
							if (target.isIn()) {
								await target.loseHp();
							}
							await player.draw(num);
						}
					}
					if (!info.size) {
						storage.delete(target);
					} else {
						storage.set(target, info);
					}
					player.setStorage("jlsg_fujian", storage, true);
				},
			},
		},
	},
	jlsg_fengyin: {
		audio: "ext:极略/audio/skill:2",
		trigger: { source: "damageBegin1" },
		logTarget: "player",
		filter(event, player) {
			if (!event.card || event.player == player) {
				return false;
			}
			if (event.card.name == "sha" && !player.hasSkill("jlsg_fengyin_sha")) {
				return true;
			}
			if (event.card.name == "juedou" && !player.hasSkill("jlsg_fengyin_juedou")) {
				return true;
			}
			return false;
		},
		check(event, player) {
			return get.attitude(player, event.player) < 0 && player.hp > 1 && !lib.jlsg.ai.aiNeedDefend(player);
		},
		async content(event, trigger, player) {
			player.addTempSkill("jlsg_fengyin_" + trigger.card.name);
			let criteria = { suit: "diamond" };
			if (get.info("jlsg_rongzhuang").escalate(player)) {
				criteria = { color: "red" };
			}
			await player.draw({ num: player.countCards("h", criteria) });
			trigger.num += trigger.player.countCards("h", criteria);
		},
		combo: "jlsg_rongzhuang",
		subSkill: {
			sha: { charlotte: true },
			juedou: { charlotte: true },
		},
	},
	jlsg_rongzhuang: {
		audio: "ext:极略/audio/skill:2",
		escalate(player) {
			return player.getEquips(1).length && player.getEquips(2).length;
		},
		trigger: { player: "useCard1" },
		forced: true,
		filter(event, player) {
			return event.card.name == "sha" && ((player.getEquips(1).length && player.countUsed("sha", true) > 1 && event.getParent().type == "phase") || player.getEquips(2).length);
		},
		async content(event, trigger, player) {
			trigger.audioed = true;
			if (player.getEquips(2).length) {
				trigger.directHit.addArray(
					game.filterPlayer(function (current) {
						return current != player;
					})
				);
			}
		},
		mod: {
			cardUsable(card, player, num) {
				if (card.name == "sha" && player.getEquips(1).length) {
					return Infinity;
				}
			},
		},
		ai: {
			directHit_ai: true,
		},
	},
	jlsg_huomo: {
		audio: "ext:极略/audio/skill:2",
		enable: "chooseToUse",
		hiddenCard(player, name) {
			if (get.type(name) != "basic") {
				return false;
			}
			const list = player.getStorage("jlsg_huomo");
			if (list.includes(name)) {
				return false;
			}
			return player.countCards("he", { color: "black" });
		},
		filter(event, player) {
			if (event.type == "wuxie" || !player.countCards("he", { color: "black" })) {
				return false;
			}
			const list = player.getStorage("jlsg_huomo");
			for (const name of lib.inpile) {
				if (get.type(name) != "basic" || list.includes(name)) {
					continue;
				}
				const card = { name: name, isCard: true };
				if (event.filterCard(card, player, event)) {
					return true;
				}
				if (name == "sha") {
					for (const nature of lib.inpile_nature) {
						card.nature = nature;
						if (event.filterCard(card, player, event)) {
							return true;
						}
					}
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const vcards = [];
				const list = player.getStorage("jlsg_huomo");
				for (let name of lib.inpile) {
					if (get.type(name) != "basic" || list.includes(name)) {
						continue;
					}
					let card = { name: name, isCard: true };
					if (event.filterCard(card, player, event)) {
						vcards.push(["基本", "", name]);
					}
					if (name == "sha") {
						for (let nature of lib.inpile_nature) {
							card.nature = nature;
							if (event.filterCard(card, player, event)) {
								vcards.push(["基本", "", name, nature]);
							}
						}
					}
				}
				return ui.create.dialog("活墨", [vcards, "vcard"], "hidden");
			},
			check(button) {
				const player = get.player();
				const card = { name: button.link[2], nature: button.link[3] };
				if (
					game.hasPlayer(function (current) {
						return player.canUse(card, current) && get.effect(current, card, player, player) > 0;
					})
				) {
					switch (button.link[2]) {
						case "tao":
							return 5;
						case "jiu":
							return 3.01;
						case "sha":
							if (button.link[3] == "fire") {
								return 2.95;
							} else if (button.link[3] == "thunder") {
								return 2.92;
							} else {
								return 2.9;
							}
						case "shan":
							return 1;
					}
				}
				return 0;
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_huomo_backup"));
				backup.viewAs = {
					name: links[0][2],
					nature: links[0][3],
				};
				return backup;
			},
			prompt(links, player) {
				return "将一张黑色牌当作" + get.translation(links[0][3] || "") + get.translation(links[0][2]);
			},
		},
		marktext: "墨",
		intro: {
			content: "本回合已因〖活墨〗使用过$",
			onunmark: true,
		},
		subSkill: {
			backup: {
				position: "he",
				filterCard(card) {
					return get.color(card) == "black";
				},
				check(card) {
					return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
				},
				ignoreMod: true,
				popname: true,
				async precontent(event, _, player) {
					if (!player.hasStorage("jlsg_huomo")) {
						player.when({ global: ["phaseAfter", "phaseBefore"] }).then(async (event, trigger, player) => {
							player.removeStorage("jlsg_huomo", true);
						});
					}
					player.markAuto("jlsg_huomo", [event.result.card.name]);
				},
			},
		},
		ai: {
			order() {
				const player = get.player();
				const event = get.event();
				const list = player.getStorage("jlsg_huomo");
				if (!list.includes("jiu") && event.filterCard({ name: "jiu" }, player, event) && get.effect(player, { name: "jiu" }) > 0) {
					return 3.1;
				}
				return 2.9;
			},
			respondSha: true,
			fireAttack: true,
			respondShan: true,
			skillTagFilter(player, tag, arg) {
				if (tag == "fireAttack") {
					return true;
				}
				if (
					player.hasCard(function (card) {
						return get.color(card) == "black";
					}, "he")
				) {
					const list = player.getStorage("jlsg_huomo");
					if (tag == "respondSha") {
						if (arg != "use") {
							return false;
						}
						if (list.includes("sha")) {
							return false;
						}
					} else if (tag == "respondShan") {
						if (list.includes("shan")) {
							return false;
						}
					}
				} else {
					return false;
				}
			},
			result: {
				player: 1,
			},
		},
	},
	jlsg_dingguan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCardToPlayered" },
		filter(event, player) {
			if (!event.isFirstTarget) {
				return false;
			}
			const phaseUse = event.getParent("phaseUse");
			return (
				get.color(event.card) == "black" &&
				event.player.isPhaseUsing() &&
				event.targets?.some(target => target.isIn()) &&
				!game.hasPlayer2(function (current) {
					return current.hasHistory("damage", evt => evt.getParent("phaseUse") === phaseUse);
				})
			);
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget({
					prompt: get.prompt(event.skill),
					prompt2: "令任意名目标角色各摸一张牌",
					selectTarget: [1, Infinity],
					filterTarget(_, player, target) {
						return get.event().targets?.includes(target);
					},
					ai(target) {
						const { player } = get.event();
						return get.effect(target, { name: "draw" }, player, player);
					},
					targets: trigger.targets,
				})
				.forResult();
		},
		async content(event, trigger, player) {
			game.asyncDraw(event.targets.sortBySeat());
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_xianshou: {
		unique: true,
		audio: "ext:极略/audio/skill:2",
		derivation: "jlsg_tiandao",
		trigger: { player: "phaseBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`仙授：选择一名角色，令其获得天道，若已拥有，则改为判定`)
				.set("ai", (target, targets) => {
					const player = get.player();
					const bool = player.hasSkill("spshicai") || player.hasSkill("yjshicai") || _status.pileTop?.isKnownBy(player);
					const bool2 = bool ? get.suit(_status.pileTop, player) != "spade" : player.countCards("h", { suit: "spade" }) > 1;
					const bool3 = bool ? get.suit(_status.pileTop, player) == "spade" : player.countCards("h", { suit: "heart" }) > 1;
					if (get.attitude(player, target) > 0) {
						if (!target.hasSkill("jlsg_tiandao")) {
							return 1.5;
						}
						if (targets) {
							for (let i of targets) {
								if (get.attitude(player, i) > 0 && !i.hasSkill("jlsg_tiandao")) {
									return 0;
								}
							}
						}
						return target.hasSkill("jlsg_tiandao") && bool2;
					}
					return target.hasSkill("jlsg_tiandao") && bool3;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const storage = target.getStorage("jlsg_tiandao", [1, 1, 1, 1]);
			if (!target.hasSkill("jlsg_tiandao")) {
				await target.addSkills(["jlsg_tiandao"]);
			} else {
				const result = await player.judge("jlsg_xianshou").forResult();
				const suit = result.suit;
				const num = [0, 1, 2, 3].randomGet();
				if (suit != "spade") {
					storage[num]++;
				} else {
					storage[num]--;
					storage[num] = Math.max(0, storage[num]);
				}
			}
			target.setStorage("jlsg_tiandao", storage, true);
		},
	},
	jlsg_tiandao: {
		onremove: true,
		marktext: "道",
		mark: true,
		intro: {
			markcount: storage => storage,
			content(storage) {
				return `准备阶段，你摸${storage[0]}张牌，随机获得不在场上且你拥有的群势力武将的${storage[1]}个技能，然后可与选择一名角色，令其随机弃置${storage[2]}张牌，对其造成${storage[3]}点雷电伤害。`;
			},
		},
		trigger: { player: "phaseZhunbeiBegin" },
		forced: true,
		filter(event, player) {
			return player.getStorage("jlsg_tiandao", [1, 1, 1, 1]).some(i => i > 0);
		},
		async content(event, trigger, player) {
			const info = player.getStorage(event.name, [1, 1, 1, 1]);
			if (info[0] > 0) {
				await player.draw(info[0]);
			}
			if (info[1] > 0) {
				const map = get.info("jlsg_tiandao").getSkill(player, info[1]);
				if (Object.values(map).flat().length) {
					await lib.jlsg.changeCharacter(player, Object.keys(map));
					await player.addSkills(Object.values(map).flat());
				} else {
					player.chat(`没有技能了`);
				}
			}
			if (info[2] < 1 && info[3] < 1) {
				return;
			} else {
				const prompt2 = [];
				if (info[2] > 0) {
					prompt2.push(`令其随机弃置${info[2]}张牌`);
				}
				if (info[3] > 0) {
					prompt2.push(`对其造成${info[3]}点雷电伤害`);
				}
				const result = await player
					.chooseTarget()
					.set("prompt", "天道：是否选择一名角色")
					.set("prompt2", prompt2.join("，"))
					.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "attack"))
					.forResult();
				if (!result?.bool || !result.targets?.length) {
					return;
				}
				player.logSkill("jlsg_tiandao", result.targets[0]);
				if (info[2] > 0) {
					await result.targets[0].randomDiscard(info[2]);
				}
				if (info[3] > 0) {
					await result.targets[0].damage(player, info[3], "thunder");
				}
				await game.delayx();
			}
		},
		getSkill(player, num) {
			const characterList = lib.jlsg.characterList.slice().randomSort();
			for (const current of game.filterPlayer2(() => true, undefined, true)) {
				characterList.removeArray(get.nameList(current));
			}
			const map = {};
			for (const name of characterList) {
				if (get.character(name, 1) !== "qun") {
					continue;
				}
				const skills = get.character(name).skills.slice().randomSort();
				for (const skill of skills) {
					if (lib.jlsg.skillDisabled(skill, player)) {
						continue;
					}
					map[name] ??= [];
					map[name].add(skill);
				}
			}
			let skills = Object.values(map).flat();
			if (skills.length > num) {
				skills = skills.randomGets(num);
			}
			const result = {};
			for (const name in map) {
				const skillsx = map[name].filter(skill => skills.includes(skill));
				if (skillsx.length) {
					result[name] = skillsx;
				}
			}
			return result;
		},
	},
	jlsg_chengfeng: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			content: "mark",
		},
		trigger: {
			player: "damageBegin3",
			global: "phaseAfter",
		},
		filter(event, player, name) {
			if (name != "phaseAfter") {
				return event.num > 0;
			}
			return player.countMark("jlsg_chengfeng") > 1;
		},
		forced: true,
		async content(event, trigger, player) {
			if (event.triggername != "phaseAfter") {
				const result = await player.judge("jlsg_chengfeng").forResult();
				const suit = result.suit;
				if (suit != "spade") {
					trigger.num--;
				} else {
					player.addMark("jlsg_chengfeng", 1);
				}
			} else {
				player.removeMark("jlsg_chengfeng", 2);
				player.insertPhase("jlsg_chengfeng");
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
	jlsg_kunfen: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["damageEnd", "loseHpEnd", "loseMaxHpAfter"] },
		forced: true,
		async content(event, trigger, player) {
			await player.draw({ num: 3 });
			if (player.countSkill(event.name) < 2) {
				await player.recover(1);
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			effect: {
				target(card, player, target) {
					if (get.tag(card, "fireDamage") && target.hasSkillTag("nofire", null, { player: target, card: card })) {
						return 0;
					} else if (get.tag(card, "thunderDamage") && target.hasSkillTag("nothunder", null, { player: target, card: card })) {
						return 0;
					} else if (get.tag(card, "damage")) {
						if (!target.hasFriend()) {
							return;
						}
						if (target.hasSkillTag("nodamage", null, { player: target, card: card })) {
							return 0;
						}
						let num = 1;
						if (get.attitude(player, target) > 0) {
							if (player.needsToDiscard()) {
								num = 0.5;
							} else {
								num = 0.3;
							}
						}
						if (target.hp >= 4) {
							num = num * 2;
						}
						if (target.hp == 3) {
							num = num * 1.5;
						}
						if (target.hp == 2) {
							num = num * 0.5;
						}
						if (!target.hasHistory("useSkill", evt => evt.skill == "jlsg_kunfen")) {
							return [1, num * 1.1];
						}
						return [1, num];
					}
				},
			},
		},
	},
	jlsg_caiyu: {
		unique: true,
		init(player, skill) {
			player.addInvisibleSkill("jlsg_caiyu_flash");
			player.setStorage(skill, {}, true);
		},
		onremove: true,
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		getList(player) {
			const configx = game.getExtensionConfig("极略", "jlsgsk_jiangwei");
			let list = {};
			const characterList = lib.jlsg.characterList
				.filter(name => {
					if (["character", "all"].includes(configx)) {
						if (!lib.translate[name]) {
							return false;
						}
						return lib.translate[name].includes("诸葛亮") || name.includes("zhugeliang");
					} else {
						return ["jlsgsr_zhugeliang", "sp_zhugeliang", "jlsgsoul_zhugeliang", "jlsgsoul_sp_zhugeliang"].includes(name);
					}
				})
				.randomSort();
			for (const name of characterList) {
				list[name] = (get.character(name).skills ?? []).filter(skill => {
					if (player.hasSkill(skill, null, false, false)) {
						return false;
					} else if (lib.jlsg.skillDisabled(skill)) {
						return false;
					}
					const info = get.info(skill);
					let filter = true;
					if (!["skills", "all"].includes(configx)) {
						if (info.ai?.combo) {
							const combo = Array.isArray(info.ai.combo) ? info.ai.combo : [info.ai.combo];
							filter = combo.every(skillx => player.hasSkill(skillx, null, false, false));
						}
					}
					return filter && (!info.zhuSkill || player.isZhu2());
				});
				if (!list[name] || !list[name].length) {
					delete list[name];
				}
			}
			return list;
		},
		async cost(event, trigger, player) {
			let configx = game.getExtensionConfig("极略", "jlsgsk_jiangwei"),
				list = get.info("jlsg_caiyu").getList(player);
			let str = "###才遇：是否减1点体力上限，随机获得一个诸葛亮";
			if (["skills", "all"].includes(configx)) {
				str += "的全部技能";
			} else {
				str += "的一个技能";
			}
			if (!Object.keys(list).length) {
				// 无可获得技能时禁止发动，避免白白失去体力上限
				event.result = { bool: false };
				return;
			}
			const result = await player
				.chooseBool(str)
				.set("list", list)
				.set("ai", (event, player) => {
					const list = Object.entries(get.event().list);
					if (player.hasSkill("jlsg_xingyun") && !player.hasSkill("shuishi")) {
						return false;
					}
					return list.length && player.maxHp > 2;
				})
				.forResult();
			event.result = {
				bool: result.bool,
				cost_data: list,
			};
		},
		async content(event, trigger, player) {
			await player.loseMaxHp();
			const configx = game.getExtensionConfig("极略", "jlsgsk_jiangwei"),
				info = event.cost_data;
			const name = Object.keys(info).randomGet();
			const skills = ["skills", "all"].includes(configx) ? info[name] : info[name]?.randomGets(1);
			if (!skills?.length) {
				return;
			}
			if (!player.storage.jlsg_caiyu[name]) {
				player.storage.jlsg_caiyu[name] = [];
			}
			if (skills.some(i => !player.storage.jlsg_caiyu[name].includes(i))) {
				player.storage.jlsg_caiyu[name].push(...skills);
			}
			player.flashAvatar(event.name, name);
			await player.addSkills(skills);
		},
		subSkill: {
			flash: {
				trigger: { player: ["logSkillBegin", "useSkillBegin", "changeSkillsAfter"] },
				filter(event, player, name) {
					if (name != "changeSkillsAfter") {
						const skill = event.sourceSkill || event.skill;
						for (let i in player.storage.jlsg_caiyu) {
							if (player.storage.jlsg_caiyu[i].includes(skill)) {
								return true;
							}
						}
						return false;
					} else {
						if (!event.getParent("jlsg_caiyu") && !event.addSkill.length) {
							return false;
						}
						for (let s of event.addSkill) {
							if (!lib.skill[s] || !lib.skill[s].trigger) {
								continue;
							}
							let tri = { ...lib.skill[s].trigger };
							if (tri.player) {
								if (typeof tri.player == "string") {
									tri.player = [tri.player];
								}
								if (Array.isArray(tri.player)) {
									if (tri.player.includes("enterGame")) {
										return true;
									}
								}
							}
						}
						return false;
					}
				},
				forced: true,
				popup: false,
				charlotte: true,
				async content(event, trigger, player) {
					if (event.triggername != "changeSkillsAfter") {
						const skill = trigger.sourceSkill || trigger.skill;
						for (let name in player.storage.jlsg_caiyu) {
							if (player.storage.jlsg_caiyu[name].includes(skill)) {
								player.flashAvatar("jlsg_caiyu", name);
								break;
							}
						}
					} else {
						let skills = trigger.addSkill.filter(i => {
							if (!lib.skill[i] || !lib.skill[i].trigger) {
								return false;
							}
							let tri = { ...lib.skill[i].trigger };
							if (tri.player) {
								if (typeof tri.player == "string") {
									tri.player = [tri.player];
								}
								if (Array.isArray(tri.player)) {
									if (tri.player.includes("enterGame")) {
										return true;
									}
								}
							}
							return false;
						});
						if (skills.length) {
							const next = game.createEvent("enterGame", false, { next: [] });
							for (let i of skills) {
								await game.createTrigger("enterGame", i, player, next);
							}
						}
					}
				},
			},
		},
	},
	jlsg_qinqing: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseJieshuBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###${get.prompt(event.skill)}###令攻击范围含有其的角色交给其一张牌`)
				.set("ai", target => {
					const player = get.event().player;
					const targets = game.filterPlayer(p => p != player && p != target).filter(p => p.countCards("he") && p.inRange(target));
					let eff = targets.map(p => -get.attitude(player, p)).reduce((a, b) => a + b, 0) + targets.length * get.attitude(player, target);
					if (target.isDamaged() && target.countCards("h") + targets.length <= player.countCards("h")) {
						eff += get.recoverEffect(target, player, player);
					}
					return eff;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const givers = game.filterPlayer(p => p != player && p != target).filter(p => p.countCards("he") && p.inRange(target));
			for (let giver of givers) {
				if (!target.isIn()) {
					return;
				}
				if (!giver.isIn()) {
					continue;
				}
				await giver.chooseToGive(target, true, "he");
			}
			if (!target.isDamaged() || target.countCards("h") > player.countCards("h")) {
				return;
			}
			let result = await player.chooseBool(`是否令${get.translation(target)}回复1点体力？`, get.recoverEffect(target, player, player) > 0).forResult();
			if (result.bool) {
				await target.recover(player);
			}
		},
	},
	jlsg_huisheng: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageBegin4" },
		filter(event, player) {
			if (!player.countCards("h")) {
				return false;
			}
			if (!event.source || event.source == player || !event.source.isIn()) {
				return false;
			}
			return true;
		},
		async cost(event, trigger, player) {
			let max = Math.min(3, player.countCards("h"));
			let prompt = `###${get.prompt(event.skill)}###令${get.translation(trigger.source)}观看你至多${max}张手牌`;
			event.result = await player
				.chooseCard(prompt, [1, max])
				.set("ai", card => {
					const cnt = Math.max(1, get.event().dmgCnt);
					if (!ui.selected.cards.length) {
						return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) + 2;
					}
					return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) / cnt;
				})
				.set("dmgCnt", trigger.num)
				.forResult();
		},
		async content(event, trigger, player) {
			const target = trigger.source;
			await target.viewCards("贿生", event.cards);
			if (target.countDiscardableCards(target, "he") >= event.cards.length) {
				let result = await target
					.chooseToDiscard(event.cards.length, "he")
					.set("dialog", [`###贿生###选择${get.cnNumber(event.cards.length)}张牌弃置，否则获得${get.translation(player)}的一张手牌并防止此伤害`, event.cards])
					.set("ai", card => {
						let target = get.event().target;
						if (lib.jlsg.ai.aiAttitude(get.player(), target) >= 0) {
							return 0;
						}
						let cnt = get.event().selectCard[0];
						let value = 8 - cnt * 1.5 + lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) - 5;
						if (cnt > 1 && cnt == target.countCards("h")) {
							value -= cnt / 2;
						}
						return value;
					})
					.set("target", player)
					.forResult();
				if (result.bool) {
					if (player.ai.shown > target.ai.shown && get.attitude(target, player) < 0) {
						target.addExpose(0.3);
					}
					return;
				}
			}
			let result = await target
				.chooseCardButton(event.cards, true, `获得的${get.translation(player)}一张牌`)
				.set("ai", card => lib.jlsg.ai.aiCardWeight(card, get.player(), get.player()))
				.forResult();
			if (result.links) {
				await target.gain(player, result.links, "giveAuto");
				trigger.cancel();
			}
		},
	},
	jlsg_manyi: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "useCardToPlayered",
			target: "useCardToTargeted",
		},
		filter(event, player, name) {
			if (event.card.name == "nanman") {
				return false;
			}
			if (name == "useCardToTargeted" && event.player == player) {
				return false;
			} else if (name == "useCardToPlayered" && !event.isFirstTarget) {
				return false;
			}
			return event.card.name == "sha" || get.type(event.card) == "trick";
		},
		prompt(event, player) {
			return `蛮裔：是否将${get.translation(event.card)}的效果改为【南蛮入侵】？`;
		},
		prompt2(event, player) {
			return `然后你可以摸一张牌`;
		},
		check(event, player, name) {
			let eff1 = 0,
				eff2 = 0,
				source = event.player,
				card = get.autoViewAs({ name: "nanman", ...event.card }, event.cards);
			if (name == "useCardToPlayered") {
				source = player;
			}
			for (let target of event.targets) {
				eff1 += get.effect(target, card, source, player);
				eff2 += get.effect(target, event.card, source, player);
			}
			return eff1 + get.effect(player, { name: "draw" }, player, player) > eff2;
		},
		async content(event, trigger, player) {
			game.log(player, "将", trigger.card, "的效果改为了【南蛮入侵】");
			trigger.card.name = "nanman";
			if (trigger.card.isCard) {
				trigger.card.isCard = false;
			}
			trigger.getParent().effectCount = get.info(trigger.card, false).effectCount || 1;
			trigger.getParent().excluded = [];
			trigger.getParent().directHit = [];
			trigger.getParent().card.storage = {};
			trigger.getParent().baseDamage = 1;
			trigger.getParent().extraDamage = 0;
			await player.draw();
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_souying: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "respondAfter" },
		filter(event, player) {
			const record = player.getStorage("jlsg_souying_record", { sha: [], shan: [] });
			switch (event.card.name) {
				case "sha":
					return game.hasPlayer(p => !record.sha.includes(p));
				case "shan":
					return game.hasPlayer(p => !record.shan.includes(p) && p.isDamaged());
				default:
					return false;
			}
		},
		async cost(event, trigger, player) {
			const cardname = trigger.card.name,
				record = player.getStorage("jlsg_souying_record", { sha: [], shan: [] });
			event.result = await player
				.chooseTarget((_, player, target) => {
					if (get.event().record[get.event().cardname].includes(target)) {
						return false;
					}
					return get.event().cardname != "shan" || target.isDamaged();
				})
				.set("prompt", get.prompt(event.name.slice(0, -5)))
				.set("prompt2", cardname == "sha" ? "对一名角色造成1点伤害" : "令一名角色回复1点体力")
				.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, get.event().cardname == "sha" ? "attack" : "support"))
				.set("record", record)
				.set("cardname", cardname)
				.forResult();
		},
		async content(event, trigger, player) {
			const {
					targets: [target],
				} = event,
				{ card } = trigger;
			player.addTempSkill("jlsg_souying_record");
			const record = player.getStorage("jlsg_souying_record", { sha: [], shan: [] });
			record[card.name].add(target);
			player.setStorage("jlsg_souying_record", record, true);
			if (card.name == "sha") {
				await target.damage();
			} else {
				await target.recover();
			}
		},
		subSkill: {
			record: {
				onremove: true,
				mark: true,
				marktext: "薮",
				intro: {
					content(storage, player) {
						let str = ["sha", "shan"]
							.map(i => {
								if (storage?.[i]?.length) {
									return `${get.translation(i)}：${get.translation(storage[i])}`;
								}
								return "";
							})
							.join("<br>");
						if (str.length) {
							return "本回合已触发<br>" + str;
						}
						return "";
					},
				},
			},
		},
	},
	jlsg_guolun: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: ["drawAfter", "discardAfter", "recoverAfter", "damageAfter"] },
		priority: 1,
		filter(event, player) {
			return game.hasPlayer(p => this.filterTargetDefault(event, player, p, false));
		},
		usable: 1,
		filterTargetDefault(trigger, player, target, isReverse) {
			const storage = player.getStorage("jlsg_guolun", 0);
			switch (storage) {
				case 0:
					if (!isReverse) {
						return false;
					}
					break;
				case 1:
					if (trigger.player != player) {
						return false;
					}
					break;
				case 2:
					if (!["draw", "discard"].includes(trigger.name)) {
						return false;
					}
					break;
			}
			let action = trigger.name;
			if (isReverse) {
				action = {
					draw: "discard",
					discard: "draw",
					recover: "damage",
					damage: "recover",
				}[trigger.name];
			}
			let source = trigger.player;
			if (trigger.name == "damage") {
				if (!trigger.source) {
					return false;
				}
				source = trigger.source;
			}
			if (source == target) {
				return false;
			}
			if (action == "discard") {
				return target.countDiscardableCards(target, "he");
			}
			if (action == "recover") {
				return target.isDamaged();
			}
			return true;
		},
		getAITarget(trigger, player, isReverse) {
			const { filterTargetDefault } = get.info("jlsg_guolun");
			let targets = game.filterPlayer(p => filterTargetDefault(trigger, player, p, isReverse));
			let action = trigger.name;
			if (isReverse) {
				action = {
					draw: "discard",
					discard: "draw",
					recover: "damage",
					damage: "recover",
				}[trigger.name];
			}
			let aiTarget,
				maxEff = 0;
			switch (action) {
				case "draw":
					return targets.filter(p => get.attitude(player, p) > 0).randomGet();
				case "discard":
					for (let target of targets) {
						let eff = -Math.min(trigger.num, target.countDiscardableCards(target, "he"));
						eff *= get.attitude(player, target);
						if (eff > maxEff) {
							maxEff = eff;
							aiTarget = target;
						}
					}
					return aiTarget;
				case "recover":
					for (let target of targets) {
						let eff = get.recoverEffect(target, trigger.source || player, player);
						if (eff > maxEff) {
							maxEff = eff;
							aiTarget = target;
						}
					}
					return aiTarget;
				case "damage":
					for (let target of targets) {
						let eff = get.damageEffect(target, trigger.source || player, player, trigger.nature);
						if (eff > maxEff) {
							maxEff = eff;
							aiTarget = target;
						}
					}
					return aiTarget;
			}
		},
		async cost(event, trigger, player) {
			let prompt2 = "选择一名角色";
			let aiTarget = get.info("jlsg_guolun").getAITarget(trigger, player, false);
			switch (trigger.name) {
				case "draw":
					prompt2 += `摸${get.cnNumber(trigger.num)}张牌`;
					break;
				case "discard":
					prompt2 += `弃${get.cnNumber(trigger.cards.length)}张牌`;
					break;
				case "recover":
					prompt2 += `回复${trigger.num}点体力`;
					break;
				case "damage": {
					let nature = "";
					if (trigger.nature) {
						nature = get.translation(trigger.nature) + "属性";
					}
					prompt2 += `受到来自${get.translation(trigger.source)}的${trigger.num}点${nature}伤害`;
					break;
				}
			}
			event.result = await player
				.chooseTarget(`###${get.prompt(event.skill)}###${prompt2}`, (_, player, target) => {
					return get.info(event.skill).filterTargetDefault(get.event().getTrigger(), player, target, false);
				})
				.set("ai", target => {
					return target == get.event().aiTarget;
				})
				.set("aiTarget", aiTarget)
				.forResult();
			if (event.result.bool) {
				let target = event.result.targets[0];
				if (trigger.source) {
					player.line2([trigger.source, target], "green");
				} else {
					player.line(target, "green");
				}
			}
		},
		line: false,
		async content(event, trigger, player) {
			let target = event.targets[0];
			switch (trigger.name) {
				case "draw":
					await target.draw(trigger.num);
					break;
				case "discard":
					await target.chooseToDiscard(true, "he", trigger.cards.length);
					break;
				case "recover":
					await target.recover(trigger.num, trigger.source || player);
					break;
				case "damage":
					await target.damage(trigger.num, trigger.source);
					break;
			}
		},
		group: "jlsg_guolun_reverse",
		derivation: ["jlsg_guolun2", "jlsg_guolun3", "jlsg_guolun4"],
		subSkill: {
			reverse: {
				audio: "jlsg_guolun",
				trigger: { global: ["drawAfter", "discardAfter", "recoverAfter", "damageAfter"] },
				filter(event, player) {
					return game.hasPlayer(p => get.info("jlsg_guolun").filterTargetDefault(event, player, p, true));
				},
				usable: 1,
				async cost(event, trigger, player) {
					let prompt2 = "选择一名角色";
					let aiTarget = get.info("jlsg_guolun").getAITarget(trigger, player, true);
					switch (trigger.name) {
						case "draw":
							prompt2 += `弃${get.cnNumber(trigger.num)}张牌`;
							break;
						case "discard":
							prompt2 += `摸${get.cnNumber(trigger.cards.length)}张牌`;
							break;
						case "recover": {
							let source = "";
							if (trigger.source) {
								source = `来自${get.translation(trigger.source)}的`;
							}
							prompt2 += `受到${source}${trigger.num}点伤害`;
							break;
						}
						case "damage":
							prompt2 += `回复${trigger.num}点体力`;
							break;
					}
					event.result = await player
						.chooseTarget(`###${get.prompt("jlsg_guolun")}###${prompt2}`, (_, player, target) => {
							return get.info("jlsg_guolun").filterTargetDefault(get.event().getTrigger(), player, target, true);
						})
						.set("ai", target => {
							return target == get.event().aiTarget;
						})
						.set("aiTarget", aiTarget)
						.forResult();
					if (event.result.bool) {
						let target = event.result.targets[0];
						if (trigger.source) {
							player.line2([trigger.source, target], "green");
						} else {
							player.line(target, "green");
						}
					}
				},
				line: false,
				async content(event, trigger, player) {
					let target = event.targets[0];
					switch (trigger.name) {
						case "draw":
							await target.chooseToDiscard(true, "he", trigger.num);
							break;
						case "discard":
							await target.draw(trigger.cards.length);
							break;
						case "recover":
							await target.damage(trigger.num, trigger.source || player);
							break;
						case "damage":
							await target.recover(trigger.num, trigger.source);
							break;
					}
				},
			},
		},
	},
	jlsg_songsang: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "die" },
		filter(event, player) {
			return event.player != player;
		},
		forced: true,
		async content(event, trigger, player) {
			let storage = player.getStorage("jlsg_guolun", 0);
			if (player.hasSkill("jlsg_guolun") && storage < 3) {
				player.setStorage("jlsg_guolun", ++storage, true);
			}
			await player.draw(game.countPlayer());
		},
	},
	jlsg_qinguo: {
		audio: "ext:极略/audio/skill:2",
		locked: false,
		mod: {
			playerEnabled(card, player, target) {
				let info = get.info(card);
				if (info.type != "equip") {
					return;
				}
				if (!player.isPhaseUsing()) {
					return;
				}
				if (info.selectTarget && info.selectTarget !== -1) {
					return true;
				}
				if (info.modTarget) {
					if (typeof info.modTarget == "boolean") {
						return info.modTarget;
					}
					if (typeof info.modTarget == "function") {
						return Boolean(info.modTarget(card, player, target));
					}
				}
			},
			selectTarget(card, player, num) {
				let info = get.info(card);
				if (info.type != "equip") {
					return;
				}
				if (!player.isPhaseUsing()) {
					return;
				}
				num = get.select(num);
				if (num[1] < 0) {
					if (num[0] === num[1]) {
						num[0] = 1;
					}
					num[1] = 1;
				}
			},
		},
		trigger: { player: "useCardAfter" },
		filter(event, player) {
			if (get.type(event.card) != "equip") {
				return false;
			}
			const vcards = get.inpileVCardList(([type, _, name, nature]) => {
				if (type != "basic") {
					return false;
				}
				const vcard = get.autoViewAs({ name, nature, isCard: true }, []);
				return player.hasUseTarget(vcard, false, false);
			});
			return vcards.length;
		},
		direct: true,
		async content(event, trigger, player) {
			const vcards = get.inpileVCardList(([type, _, name, nature]) => {
				if (type != "basic") {
					return false;
				}
				const vcard = get.autoViewAs({ name, nature, isCard: true }, []);
				return player.hasUseTarget(vcard, false, false);
			});
			let result = await player
				.chooseButton([get.prompt("jlsg_qinguo"), [vcards, "vcard"]])
				.set("ai", ({ link: [_, __, name, nature] }) => {
					const vcard = get.autoViewAs({ name, nature, isCard: true }, []);
					return get.player().getUseValue(vcard, false, false);
				})
				.forResult();
			if (!result.bool) {
				return;
			}
			let card = { name: result.links[0][2], nature: result.links[0][3], isCard: true };
			await player.chooseUseTarget(card, false).set("logSkill", event.name);
		},
		group: ["jlsg_qinguo_gain"],
		subSkill: {
			gain: {
				audio: "jlsg_qinguo",
				trigger: {
					global: ["loseAfter", "loseAsyncAfter", "cardsDiscardAfter", "equipAfter"],
				},
				filter(event, player) {
					let cards = this.getCards(event, player);
					return cards.length;
				},
				usable: 1,
				async cost(event, trigger, player) {
					let cards = get.info(event.skill).getCards(trigger, player);
					if (cards.length == 1) {
						let prompt = `###${get.prompt("jlsg_qinguo")}###获得弃牌堆中的${get.translation(cards)}`;
						event.result = await player.chooseBool(prompt, true).forResult();
						if (event.result.bool) {
							event.result.cards = cards;
						}
					} else {
						let prompt = `###${get.prompt("jlsg_qinguo")}###获得弃牌堆中的一张牌`;
						event.result = await player
							.chooseCardButton(prompt, cards)
							.set("ai", button => {
								let player = get.player();
								let card = button.link;
								let value = get.value(card);
								let cnt = player.countCards("hx", {
									type: "equip",
									subtype: get.subtype(card),
								});
								if (cnt) {
									value /= 1 + 2 * cnt;
								}
								if (player.countCards("hx", { name: card.name })) {
									value /= 2;
								}
								return value;
							})
							.forResult();
						if (event.result.bool) {
							event.result.cards = event.result.links.slice();
						}
					}
				},
				async content(event, trigger, player) {
					await player.gain(event.cards[0], "gain2");
				},
				getCards(event, player) {
					if (!event.getd || !event.getl) {
						return false;
					}
					let cards = event.getd();
					return cards.filter(card => {
						if (get.position(card) != "d") {
							return false;
						}
						return game.hasPlayer(current => {
							let evt = event.getl(current);
							if (!evt?.es?.includes(card)) {
								return false;
							}
							if (card.willBeDestroyed("discardPile", current, event)) {
								return false;
							}
							return true;
						});
					});
				},
			},
		},
	},
	jlsg_zhenge: {
		unique: true,
		init(player) {
			player.addInvisibleSkill("jlsg_zhenge_use");
			game.addGlobalSkill("jlsg_zhenge_mod", player);
		},
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "useCardAfter" },
		filter(event, player) {
			const bool = player.hasHistory("lose", evt => {
				if (evt.getParent() != event) {
					return false;
				}
				for (let i in evt.gaintag_map) {
					if (evt.gaintag_map[i].includes("jlsg_zhenge")) {
						return true;
					}
				}
				return false;
			});
			return !bool;
		},
		forced: true,
		async content(event, trigger, player) {
			const cards = get.bottomCards(1);
			await player.gain(cards, "draw").set("gaintag", ["jlsg_zhenge"]);
			game.log(player, "获得了牌堆底的一张牌");
		},
		get effect() {
			const negative = {
				横置: async function (event, trigger, player) {
					await player.link();
				},
				翻面: async function (event, trigger, player) {
					await player.turnOver();
				},
				"随机弃置1-5张牌": async function (event, trigger, player) {
					let num = Math.min(event.num, player.countDiscardableCards(player, "he"));
					await player.discard(player.getDiscardableCards(player, "he").randomGets(num));
				},
				"随机受到1-3点伤害": async function (event, trigger, player) {
					await player.damage(event.num, event.source);
				},
				"随机受到1-3点雷电伤害": async function (event, trigger, player) {
					await player.damage(event.num, "thunder", event.source);
				},
				"随机受到1-3点火焰伤害": async function (event, trigger, player) {
					await player.damage(event.num, "fire", event.source);
				},
				"随机失去1-3点体力": async function (event, trigger, player) {
					await player.loseHp(event.num);
				},
				"随机减1-3点体力上限": async function (event, trigger, player) {
					await player.loseMaxHp(event.num);
				},
				随机失去1个技能: async function (event, trigger, player) {
					let skills = player.getSkills(null, false, false);
					if (skills.length) {
						let skill = skills.randomGet();
						await player.removeSkills(skill);
					}
				},
			};
			const positive = {
				"随机摸1-5张牌": async function (event, trigger, player) {
					await player.draw(event.num);
				},
				"从牌堆或弃牌堆随机获得1-2张装备牌，1-2张基本牌，1-2张锦囊牌": async function (event, trigger, player) {
					let type = ["basic", "trick", "equip"],
						num = Math.floor(Math.random() * 2 + 1),
						cardPile = Array.from(ui.cardPile.childNodes).concat(Array.from(ui.discardPile.childNodes)),
						cards = [];
					while (type.length) {
						let type2 = type.randomRemove();
						cards = cardPile.filter(c => get.type2(c) == type2).randomGets(num);
						if (cards.length) {
							break;
						} else {
							cards = [];
						}
					}
					if (cards.length) {
						type = get.translation(get.type2(cards[0]));
					} else {
						type = get.translation(type[0]);
					}
					game.log(player, `随机到的正面效果为<span style='color:#e83535'>从牌堆或弃牌堆获得${get.cnNumber(num)}张${type}牌</span>`);
					if (cards.length) {
						await player.gain(cards, "draw");
					} else {
						game.log("但是牌堆中没有这种牌");
					}
				},
				"随机回复1-3点体力": async function (event, trigger, player) {
					await player.recover(event.num, event.source);
				},
				"随机加1-3点体力上限": async function (event, trigger, player) {
					await player.gainMaxHp(event.num);
				},
				"使用杀的次数上限+1": async function (event, trigger, player) {
					if (!player.hasSkill("jlsg_zhenge_effect")) {
						player.addSkill("jlsg_zhenge_effect");
					}
					const storage = player.getStorage("jlsg_zhenge_effect", {
						draw: 0,
						maxHandCards: 0,
						sha: 0,
					});
					storage.sha++;
					player.setStorage("jlsg_zhenge_effect", storage, true);
				},
				"摸牌数+1": async function (event, trigger, player) {
					if (!player.hasSkill("jlsg_zhenge_effect")) {
						player.addSkill("jlsg_zhenge_effect");
					}
					const storage = player.getStorage("jlsg_zhenge_effect", {
						draw: 0,
						maxHandCards: 0,
						sha: 0,
					});
					storage.draw++;
					player.setStorage("jlsg_zhenge_effect", storage, true);
				},
				"手牌上限+1": async function (event, trigger, player) {
					if (!player.hasSkill("jlsg_zhenge_effect")) {
						player.addSkill("jlsg_zhenge_effect");
					}
					const storage = player.getStorage("jlsg_zhenge_effect", {
						draw: 0,
						maxHandCards: 0,
						sha: 0,
					});
					storage.maxHandCards++;
					player.setStorage("jlsg_zhenge_effect", storage, true);
				},
				随机获得1个技能: async function (event, trigger, player) {
					const characterList = lib.jlsg.characterList.slice();
					for (const current of game.filterPlayer2()) {
						characterList.removeArray(get.nameList(current));
					}
					characterList.randomSort();
					if (!characterList.length) {
						game.log("没有可获得技能的武将");
						return;
					}
					let list;
					search: for (const name of characterList) {
						const skills = get.character(name).skills || [];
						for (const skill of skills) {
							if (lib.jlsg.skillDisabled(skill, player)) {
								continue;
							}
							list = [name, skill];
							break search;
						}
					}
					if (!list?.length) {
						game.log("没有可获得的技能");
						return;
					}
					player.flashAvatar("jlsg_zhenge_effect", list[0]);
					await player.addSkills([list[1]]);
				},
			};
			delete this.effect;
			this.effect = { positive, negative };
			return { positive, negative };
		},
		subSkill: {
			mod: {
				charlotte: true,
				mod: {
					aiOrder(player, card, num) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_zhenge"))) {
							return num - 5;
						}
					},
					aiValue(player, card, num) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_zhenge"))) {
							return num + 5;
						}
					},
					aiUseful(player, card, num) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_zhenge"))) {
							return num + 1;
						}
					},
					ignoredHandcard(card, player) {
						if (card.hasGaintag("jlsg_zhenge")) {
							return true;
						}
					},
					cardDiscardable(card, player, name) {
						if (name == "phaseDiscard" && card.hasGaintag("jlsg_zhenge")) {
							return false;
						}
					},
					cardUsable(card, player, num) {
						let vcard = get.autoViewAs(card);
						if (vcard.cards.some(cardx => cardx.hasGaintag("jlsg_zhenge"))) {
							return Infinity;
						}
					},
				},
			},
			use: {
				audio: "ext:极略/audio/skill:2",
				trigger: { player: "useCardToTargeted" },
				filter(event, player, name, target) {
					if (!event.target) {
						return false;
					}
					if (!["red", "black"].includes(get.color(event.card, player))) {
						return false;
					}
					return player.hasHistory("lose", evt => {
						if (evt.getParent() != event.getParent()) {
							return false;
						}
						for (let i in evt.gaintag_map) {
							if (evt.gaintag_map[i].includes("jlsg_zhenge")) {
								return true;
							}
						}
						return false;
					});
				},
				async cost(event, trigger, player) {
					const target = trigger.target,
						color = get.color(trigger.card, player);
					let str = `枕戈：是否令${get.translation(target)}随机受到一种`;
					if (color == "red") {
						str += "正";
					} else {
						str += "负";
					}
					str += "面效果？";
					const result = await player
						.chooseBool(str)
						.set("color", get.color(trigger.card, player))
						.set("target", target)
						.set("ai", (event, player) => {
							const target = get.event().target,
								{ color } = get.event();
							const jlsgAi = lib.jlsg.ai;
							return player !== target && get.attitude(player, target) > 0 ? color == "red" : color == "black";
						})
						.forResult();
					event.result = {
						bool: result.bool,
						targets: [target],
						cost_data: { color },
					};
				},
				async content(event, trigger, player) {
					const { color } = event.cost_data,
						target = event.targets[0];
					const next = game.createEvent("jlsg_zhenge_effect", false);
					next.player = target;
					next.source = player;
					let effect = Object.keys(get.info("jlsg_zhenge").effect[color == "red" ? "positive" : "negative"])
						.filter(i => {
							if (i == "随机回复1-3点体力") {
								return get.recoverEffect(target, player, target) > 0;
							} else if (i == "随机失去1个技能") {
								return target.getSkills(null, false, false).length;
							}
							return true;
						})
						.randomGet();
					if (effect != "从牌堆或弃牌堆随机获得1-2张装备牌，1-2张基本牌，1-2张锦囊牌") {
						let str = effect.slice();
						if (str.indexOf("1-") > -1) {
							let num1 = str.indexOf("1-");
							let str2 = str[num1 + 2];
							let num = Math.floor(Math.random() * Number(str2) + 1);
							next.num = num;
							str = str.slice(2).replace(`1-${str2}`, get.cnNumber(num));
						} else if (str.indexOf("1") > -1 && str.indexOf("+1") == -1) {
							str = str.replace(`1`, "一");
						}
						game.log(target, `随机到的${color == "red" ? "正" : "负"}面效果为<span style='color:#e83535'>${str}</span>`);
					}
					next.setContent(get.info("jlsg_zhenge").effect[color == "red" ? "positive" : "negative"][effect]);
					await next;
				},
			},
			effect: {
				mod: {
					cardUsable(card, player, num) {
						if (!player.storage.jlsg_zhenge_effect) {
							return;
						}
						const add = player.storage.jlsg_zhenge_effect.sha;
						if (card.name == "sha") {
							return num + add;
						}
					},
					maxHandcard(player, num) {
						if (!player.storage.jlsg_zhenge_effect) {
							return;
						}
						const add = player.storage.jlsg_zhenge_effect.maxHandCards;
						return num + add;
					},
				},
				onremove: true,
				mark: true,
				marktext: "戈",
				intro: {
					mark(dialog, num, player) {
						let list = Object.entries(player.storage.jlsg_zhenge_effect).filter(i => i[1] > 0);
						if (list.length) {
							for (let i of list) {
								if (i[0] == "draw") {
									dialog.addText(`摸牌阶段摸牌数+${i[1]}`);
								} else if (i[0] == "maxHandCards") {
									dialog.addText(`手牌上限+${i[1]}`);
								} else if (i[0] == "sha") {
									dialog.addText(`出杀次数+${i[1]}`);
								}
							}
						} else {
							return ``;
						}
					},
				},
				charlotte: true,
				trigger: { player: "phaseDrawBegin1" },
				filter(event, player) {
					if (event.fixed) {
						return false;
					}
					return player.storage && player.storage.jlsg_zhenge_effect.draw;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.storage.jlsg_zhenge_effect.draw;
				},
			},
		},
		ai: {
			//@.修改
			effect: {
				player_use(card, player, target) {
					let vcard = get.autoViewAs(card);
					if (!vcard.cards.some(cardx => cardx.hasGaintag("jlsg_zhenge"))) {
						return [1, 1];
					} else if (get.color(card) == "black") {
						return [1, 0, 1, -1];
					} else if (get.color(card) == "red") {
						return [1, 0, 1, 1];
					}
				},
			},
		},
	},
	jlsg_xinghan: {
		marktext: "汉",
		intro: {
			nocount: true,
			mark(dialog, content, player) {
				let storage = Array.from(player.getStorage("jlsg_xinghan", new Map()).values()).slice(1);
				if (storage?.length) {
					if (player == game.me || player.isUnderControl()) {
						dialog.addText("已招募武将：");
						dialog.add([storage.map(i => [i[0], i.slice(1)]), get.info("jlsg_xinghan").characterInfo]);
					} else {
						return "共有" + get.cnNumber(storage.length) + "名招募武将";
					}
				}
			},
		},
		audio: "ext:极略/audio/skill:2",
		unique: true,
		priority: 1,
		//角色列表
		get getCharacters() {
			const characterList = lib.jlsg.characterList.slice(),
				list = {};
			characterList.addArray(Object.keys(lib.characterPack["jlsg_sy"]).filter(name => name.endsWith("baonu")));
			for (const name of characterList) {
				const group = get.character(name, 1);
				list[group] ??= [];
				list[group].add(name);
			}
			delete this.getCharacters;
			this.getCharacters = list;
			return list;
		},
		init(player, skill) {
			if (!player.invisibleSkills.includes("jlsg_xinghan_turn")) {
				let nameIndex = null,
					nameList = ["name1", "name2"].filter(prop => player[prop]).map(prop => player[prop]);
				for (let name in nameList) {
					const skills = get.character(nameList[name])?.skills || [];
					if (skills.includes(skill)) {
						nameIndex = `name${Number(name) + 1}`;
					}
				}
				player.setStorage(
					"jlsg_xinghan_turn",
					{
						nameIndex, //主副将位置
						dead: [], //阵亡招募武将的势力
					},
					true
				);
				if (!nameIndex) {
					return;
				}
				player.addInvisibleSkill("jlsg_xinghan_turn");
				const name = player[nameIndex];
				const info = get.character(name);
				let { hp = 1, maxHp = 1, hujia = 0 } = info;
				//主公/地主加成
				if (player.isZhu2()) {
					if (!info.initFilters?.includes("noZhuHp")) {
						hp++;
						maxHp++;
					}
				}
				player.setStorage(skill, new Map([[0, [name, info.group, [hp, maxHp, hujia], info.skills]]]), true);
			}
		},
		onremove(player, skill) {
			player.removeStorage(skill, true);
			if (player.invisibleSkills.includes("jlsg_xinghan_turn")) {
				player.removeInvisibleSkill("jlsg_xinghan_turn");
			}
		},
		trigger: {
			global: "gameDrawBegin",
			player: "phaseEnd",
		},
		filter(event, player, name) {
			if (!player.getStorage("jlsg_xinghan_turn")?.nameIndex) {
				return false;
			}
			if (name == "phaseEnd") {
				return !event.skill || event.skill != "jlsg_xinghan_turn";
			}
			return true;
		},
		async cost(event, trigger, player) {
			const dead = player.getStorage("jlsg_xinghan_turn").dead,
				storage = Array.from(player.getStorage("jlsg_xinghan", new Map([])).values()).slice(1),
				{ getCharacters } = get.info(event.skill);
			let group = ["wei", "shu", "wu", "qun", "shen", "jlsgsy"]
				.filter(group => !dead.includes(group))
				.filter(group => {
					return getCharacters[group]?.filter(name => {
						if (storage.some(info => info[0].includes(name))) {
							return false;
						}
						return !game.hasPlayer2(current => get.nameList(current).includes(name));
					}).length;
				});
			if (!group.length) {
				return;
			}
			let storageGroups = storage.map(info => info[1]);
			if (storage.length == 3) {
				group = group.filter(i => storageGroups.includes(i));
			}
			const result = await player
				.chooseControl(group, "cancel2")
				.set("prompt", "兴汉：请选择一个势力")
				.set("ai", () => get.event().choice)
				.set(
					"choice",
					(function () {
						if (!storageGroups.includes("shen") && group.includes("shen")) {
							return "shen";
						}
						return group.randomGet();
					})()
				)
				.forResult();
			event.result = {
				bool: result.control != "cancel2",
				cost_data: { control: result.control },
			};
		},
		async content(event, trigger, player) {
			const control = event.cost_data.control,
				storage = player.getStorage(event.name, new Map([])),
				{ getCharacters } = get.info(event.name);
			const storagex = Array.from(storage.entries()),
				characterList = getCharacters[control]
					.filter(i => {
						if (storagex.map(i => i[1][0]).includes(i)) {
							return false;
						}
						return !game.hasPlayer2(current => get.nameList(current).includes(i));
					})
					.randomGets(3);
			if (!characterList.length) {
				return;
			}
			let str = "";
			if (storagex.length > 1) {
				str = "<br>已招募武将：";
				for (let info of storagex) {
					if (info[0] == 0) {
						continue;
					}
					let hpInfo = info[1][2];
					let str2 = `(${hpInfo[0]}/${hpInfo[1]}${hpInfo[3] ? `/${hpInfo[3]}` : ""})`;
					str += get.translation(info[0]) + str2 + "<br>";
				}
			}
			let result = await player
				.chooseButton(true, [`###兴汉：请选择一名武将加入我方阵营###${str}`, [characterList, "character"]])
				.set("ai", function (button) {
					return get.rank(button.link, true) - get.character(button.link).hp;
				})
				.forResult();
			if (result.bool) {
				const name = result.links[0];
				const info = get.character(name);
				let { hp = 1, maxHp = 1, hujia = 0, group, skills = [] } = info;
				//主公/地主加成
				if (player.isZhu2()) {
					if (!info.initFilters?.includes("noZhuHp")) {
						hp++;
						maxHp++;
					}
				}
				let hpInfo = [hp, maxHp, hujia];
				skills = skills.filter(skill => {
					const skillInfo = get.info(skill);
					if (!skillInfo) {
						return false;
					}
					return !skillInfo.zhuSkill || (skillInfo.zhuSkill && player.isZhu2());
				});
				const same = storagex.find(i => i[0] != 0 && i[1][1] == group);
				//替换部分
				if (same) {
					let result = await player
						.chooseBool(`兴汉：是否将招募武将${get.translation(same[1][0])}替换为${get.translation(name)}？`)
						.set("ai", () => get.event().check)
						.set(
							"check",
							(function () {
								//@.修改
								return get.rank(name, true) - get.character(name).hp - get.rank(same[1][0], true) + get.character(same[1][0]).hp > 0;
							})()
						)
						.forResult();
					if (!result.bool) {
						return;
					}
					if (game.getExtensionConfig("极略", "jlsgsk_wanniangongzhu") === "false") {
						hpInfo = same[1][2];
					}
					let removeSkills = storage.get(same[0])[3];
					for (let i of removeSkills) {
						player.removeSkill(i);
					}
					storage.set(same[0], [name, control, hpInfo, skills]);
				} else {
					storage.set(storage.size, [name, control, hpInfo, skills]);
				}
				player.setStorage(event.name, storage, true);
				game.broadcastAll(
					function (name, info) {
						if (_status.characterlist) {
							_status.characterlist.remove(name);
							if (info) {
								_status.characterlist.add(info);
							}
						}
					},
					name,
					same?.[1]?.[0]
				);
				if (event.triggername != "phaseEnd") {
					await get.info("jlsg_xinghan").chooseCharacter(player);
				}
			}
		},
		reinitCharacters(player, to, insert = false) {
			//切换角色的content
			const rawPairs = [player.name1],
				nameIndex = player.getStorage("jlsg_xinghan_turn").nameIndex,
				storage = Array.from(player.getStorage("jlsg_xinghan", new Map()).entries());
			const master = storage[0][1][0];
			if (player.name2 && get.character(player.name2)) {
				rawPairs.push(player.name2);
			}
			const newPairs = rawPairs.reduce((list, name) => {
				if (name == player[nameIndex]) {
					list.push(to);
				} else {
					list.push(name);
				}
				return list;
			}, []);
			const fromInfo = storage.find(info => info[1][0] == player[nameIndex]),
				toInfo = storage.find(info => info[1][0] == to);
			if (fromInfo[1][0] == toInfo[1][0]) {
				return;
			}
			let next,
				evt = get.event().getParent("phase");
			if (insert && evt && evt.parent && evt.parent.next) {
				next = game.createEvent("jlsg_xinghan_change", false, evt.parent);
			} else {
				next = game.createEvent("jlsg_xinghan_change", false);
			}
			next.player = player;
			next.newPairs = newPairs;
			next.info = { fromInfo, toInfo };
			next.setContent(async function (event, trigger, player) {
				const rawPairs = [player.name1];
				if (player.name2 && get.character(player.name2)) {
					rawPairs.push(player.name2);
				}
				event.rawPairs = rawPairs;
				const newPairs = event.newPairs;
				const removeSkills = event.info.fromInfo[1][3].slice(0),
					addSkills = event.info.toInfo[1][3].slice(0);
				for (let i = 0; i < Math.min(2, rawPairs.length); i++) {
					let rawName = rawPairs[i],
						newName = newPairs[i];
					if (rawName != newName) {
						game.log(player, `将${i == 0 ? "主" : "副"}将从`, `#b${get.translation(rawName)}`, "变更为了", `#b${get.translation(newName)}`);
					}
				}
				player.reinit2(newPairs);
				event.addSkill = addSkills.unique();
				event.removeSkill = removeSkills.unique().removeArray(event.addSkill);

				//手动失去技能
				if (event.removeSkill.length) {
					for (let skill of event.removeSkill) {
						get.event().clearStepCache();
						let info = lib.skill[skill];
						game.broadcastAll(
							function (player, skill) {
								player.skills.remove(skill);
								player.hiddenSkills.remove(skill);
								player.invisibleSkills.remove(skill);
								delete player.tempSkills[skill];
								for (let i in player.additionalSkills) {
									player.additionalSkills[i].remove(skill);
								}
							},
							player,
							skill
						);
						player.checkConflict(skill);
						if (info) {
							player.removeSkillTrigger(skill);
							if (!info.keepSkill) {
								player.removeAdditionalSkills(skill);
							}
						}
						player.enableSkill(skill + "_awake");
						game.callHook("removeSkillCheck", [skill, player]);
					}
				}
				//获得技能
				if (event.addSkill.length) {
					player.addSkill(event.addSkill);
				}
				const storage = player.getStorage("jlsg_xinghan", new Map());
				let fromInto2 = storage.get(event.info.fromInfo[0]);
				fromInto2[2] = [player.hp, player.maxHp, player.hujia];
				storage.set(event.info.fromInfo[0], fromInto2);
				player.setStorage("jlsg_xinghan", storage, true);
				game.broadcastAll(
					function (player, event) {
						player.hp = event.info.toInfo[1][2][0];
						player.maxHp = event.info.toInfo[1][2][1];
						player.hujia = event.info.toInfo[1][2][2];
					},
					player,
					event
				);
				if (to == master) {
					player.unmarkSkill("jlsg_xinghan_turn");
				} else {
					player.markSkill("jlsg_xinghan_turn");
				}
				player.update();
			});
			return next;
		},
		chooseCharacter(player, insert = false) {
			//选择登场角色
			const character = Array.from(player.getStorage("jlsg_xinghan", new Map()).values()),
				master = character[0][0];
			const next = game.createEvent("jlsg_xinghan_choose", false);
			next.player = player;
			next.master = master;
			next.insert = insert;
			next.setContent(async function (event, trigger, player) {
				const result = await player
					.chooseButton(true, ["兴汉：请选择要上场的武将", [character.map(i => [i[0], i.slice(1)]), get.info("jlsg_xinghan").characterInfo]])
					.set("ai", function (button) {
						const event = get.event();
						if (event.getParent("phase") && button.link[0] == event.getParent().master) {
							return -114514;
						}
						return get.rank(button.link[0], true);
					})
					.forResult();
				if (result.bool) {
					const name = result.links[0][0];
					get.info("jlsg_xinghan").reinitCharacters(player, name, event.insert);
				}
			});
			return next;
		},
		characterInfo(item, type, position, noclick, node) {
			//此处为信息显示部分，待优化
			const _item = item;
			item = _item[0];
			if (node) {
				node.classList.add("button");
				node.classList.add("character");
				node.style.display = "";
			} else {
				node = ui.create.div(".button.character", position);
			}
			node._link = item;
			node.link = item;
			let double = get.is.double(node._link, true);
			if (double) {
				node._changeGroup = true;
			}
			let func = function (node, item) {
				node.setBackground(item, "character");
				if (node.node) {
					node.node.name.remove();
					node.node.hp.remove();
					node.node.group.remove();
					node.node.intro.remove();
					if (node.node.replaceButton) {
						node.node.replaceButton.remove();
					}
				}
				node.node = {
					name: ui.create.div(".name", node),
					hp: ui.create.div(".hp", node),
					group: ui.create.div(".identity", node),
					intro: ui.create.div(".intro", node),
				};
				let infoitem = get.character(item),
					info = _item[1][1];
				node.node.name.innerHTML = get.slimName(item);
				let hp = info[0],
					maxHp = info[1],
					hujia = info[2];
				if (lib.config.buttoncharacter_style == "default" || lib.config.buttoncharacter_style == "simple") {
					if (lib.config.buttoncharacter_style == "simple") {
						node.node.group.style.display = "none";
					}
					node.classList.add("newstyle");
					node.node.name.dataset.nature = get.groupnature(get.bordergroup(infoitem));
					node.node.group.dataset.nature = get.groupnature(get.bordergroup(infoitem), "raw");
					ui.create.div(node.node.hp);
					let str = get.numStr(hp);
					if (hp !== maxHp) {
						str += "/";
						str += get.numStr(maxHp);
					}
					let textnode = ui.create.div(".text", str, node.node.hp);
					if (hp == 0) {
						node.node.hp.hide();
					} else if (get.infoHp(hp) <= 3) {
						node.node.hp.dataset.condition = "mid";
					} else {
						node.node.hp.dataset.condition = "high";
					}
					if (hujia > 0) {
						ui.create.div(node.node.hp, ".shield");
						ui.create.div(".text", get.numStr(hujia), node.node.hp);
					}
				} else {
					if (maxHp > 14) {
						if (hp !== maxHp || hujia > 0) {
							node.node.hp.innerHTML = hp;
						} else {
							node.node.hp.innerHTML = get.numStr(hp);
						}
						node.node.hp.classList.add("text");
					} else {
						for (let i = 0; i < maxHp; i++) {
							let next = ui.create.div("", node.node.hp);
							if (i >= hp) {
								next.classList.add("exclude");
							}
						}
						for (let i = 0; i < hujia; i++) {
							ui.create.div(node.node.hp, ".shield");
						}
					}
				}
				if (node.node.hp.childNodes.length == 0) {
					node.node.name.style.top = "8px";
				}
				if (node.node.name.querySelectorAll("br").length >= 4) {
					node.node.name.classList.add("long");
					if (lib.config.buttoncharacter_style == "old") {
						node.addEventListener("mouseenter", ui.click.buttonnameenter);
						node.addEventListener("mouseleave", ui.click.buttonnameleave);
					}
				}
				node.node.intro.innerHTML = lib.config.intro;
				if (!noclick) {
					lib.setIntro(node);
				}
				if (infoitem[1]) {
					if (double) {
						node.node.group.innerHTML = double.reduce((previousValue, currentValue) => `${previousValue}<div data-nature="${get.groupnature(currentValue)}">${get.translation(currentValue)}</div>`, "");
						if (double.length > 4) {
							if (new Set([5, 6, 9]).has(double.length)) {
								node.node.group.style.height = "48px";
							} else {
								node.node.group.style.height = "64px";
							}
						}
					} else {
						node.node.group.innerHTML = `<div>${get.translation(infoitem[1])}</div>`;
					}
					node.node.group.style.backgroundColor = get.translation(`${get.bordergroup(infoitem)}Color`);
				} else {
					node.node.group.style.display = "none";
				}
			};
			node.refresh = func;
			node.refresh(node, item);
			node.link = _item;
			node._customintro = uiintro => {
				let skills = _item[1][2];
				for (let skill of skills) {
					uiintro.add('<div style="width:calc(100% - 10px);display:inline-block"><div class="skill">【' + get.skillTranslation(skill, get.player()) + "】</div><div>" + get.skillInfoTranslation(skill, get.player()) + "</div></div>");
				}
			};
			return node;
		},
	},
	//切换角色
	jlsg_xinghan_turn: {
		unique: true,
		locked: true,
		charlotte: true,
		lastDo: true,
		priority: -114514,
		trigger: {
			player: ["phaseBefore", "phaseAfter", "dieBefore", "changeSkillsEnd", "changeCharacterAfter"],
		},
		marktext: "募",
		intro: {
			name: "兴汉",
			content(storage, player) {
				const master = Array.from(player.getStorage("jlsg_xinghan", new Map()).values())[0][0];
				return `此为${get.translation(master)}招募的武将`;
			},
		},
		filter(event, player, name) {
			if (player.getStorage("jlsg_xinghan", new Map()).size < 2) {
				return false;
			}
			const storage = player.getStorage("jlsg_xinghan", new Map());
			const nameIndex = player.getStorage("jlsg_xinghan_turn", {
				nameIndex: "name1",
			}).nameIndex;
			const originName = player[nameIndex],
				master = storage.get(0)?.[0] || originName;
			const num = Array.from(storage.values()).findIndex(info => info[0] == originName),
				max = storage.size - 1;
			if (["phaseBefore", "dieBefore"].includes(name)) {
				if (originName == master) {
					return false;
				}
				if (name == "phaseBefore") {
					if (player.isTurnedOver() && !event._noTurnOver) {
						return false;
					}
					return !event.skill;
				}
			} else if (name == "phaseAfter") {
				return max >= num && (event.skill == "jlsg_xinghan" || (num == 0 && !event.skill));
			} else if (name == "changeSkillsEnd") {
				if (game.getExtensionConfig("极略", "jlsgsk_wanniangongzhu") === "false" && event.addSkill?.length) {
					return true;
				}
				return event.removeSkill?.some(i => {
					let skills = storage.get(num)?.[3] || [];
					return skills.includes(i);
				});
			}
			return true;
		},
		forced: true,
		popup: false,
		async content(event, trigger, player) {
			const storage = player.getStorage("jlsg_xinghan", new Map());
			const nameIndex = player.getStorage("jlsg_xinghan_turn", {
				nameIndex: "name1",
			}).nameIndex;
			const originName = player[nameIndex],
				master = storage.get(0)?.[0] || originName;
			const num = Array.from(storage.values()).findIndex(info => info[0] == originName),
				max = storage.size - 1;
			if (["phaseBefore", "dieBefore"].includes(event.triggername)) {
				if (originName != master) {
					await get.info("jlsg_xinghan").reinitCharacters(player, master);
					if (event.triggername == "dieBefore") {
						if (storage.get(num)?.length) {
							let phase = trigger.getParent(event => {
								if (event.name != "phase" || event.player != player) {
									return false;
								}
								return event.skill == "jlsg_xinghan_turn";
							}, true);
							if (phase) {
								phase.jlsg_xinghan_turn = num;
							}
							trigger.cancel();
							let info = storage.get(num).slice();
							storage.delete(num);
							for (let i of info[3]) {
								player.removeSkill(i);
							}
							let turnStorage = player.getStorage("jlsg_xinghan_turn");
							turnStorage.dead.add(info[1]);
							player.setStorage("jlsg_xinghan_turn", turnStorage, true);
							game.broadcastAll(function (name) {
								if (_status.characterlist) {
									_status.characterlist.add(name);
								}
							}, info[0]);
							info = Array.from(storage.entries());
							info.forEach((v, i) => {
								if (i >= num) {
									v[0]--;
								}
							});
							player.setStorage("jlsg_xinghan", new Map(info), true);
						}
					}
				}
			} else if (event.triggername == "changeSkillsEnd") {
				let info = storage.get(num);
				if (trigger.removeSkill?.length) {
					for (let i of trigger.removeSkill) {
						if (info[3].includes(i)) {
							info[3].remove(i);
						}
					}
				}
				if ((game.getExtensionConfig("极略", "jlsgsk_wanniangongzhu") === "false" || trigger.getParent().name == "changeCharacter") && trigger.addSkill?.length) {
					let addSkill = trigger.addSkill;
					if (trigger.getParent().name == "changeCharacter") {
						const evt = trigger.getParent();
						let skills = get.character(evt.newPairs[nameIndex == "name2" ? 1 : 0]).skills.filter(skill => {
							return evt.addSkill.includes(skill);
						});
					}
					for (let i of addSkill) {
						if (!info[3].includes(i)) {
							info[3].add(i);
						}
					}
				}
				storage.set(num, info);
				player.setStorage("jlsg_xinghan", storage, true);
			} else if (event.triggername == "changeCharacterAfter") {
				let info = storage.get(num);
				info[0] = trigger.newPairs[nameIndex == "name2" ? 1 : 0];
				storage.set(num, info);
				player.setStorage("jlsg_xinghan", storage, true);
			} else {
				if (trigger.jlsg_xinghan_turn >= max || num >= max) {
					await get.info("jlsg_xinghan").chooseCharacter(player, true);
				} else {
					let numx = trigger.jlsg_xinghan_turn || num + 1;
					const name = storage.get(numx)[0];
					get.info("jlsg_xinghan").reinitCharacters(player, name, true);
					player.insertPhase("jlsg_xinghan").set("_noTurnOver", true);
					player.phaseNumber--;
				}
			}
		},
	},
	jlsg_qianchong: {
		audio: "ext:极略/audio/skill:2",
		group: ["jlsg_qianchong_red", "jlsg_qianchong_black", "jlsg_qianchong_extra"],
		subSkill: {
			red: {
				audio: "jlsg_qianchong",
				trigger: { global: "phaseEnd" },
				priority: 1,
				filter(event, player) {
					let evts = player.getHistory("useCard", e => get.color(e.card) == "red");
					return evts.length == 1;
				},
				async cost(event, trigger, player) {
					let result = await player
						.chooseTarget(`###${get.prompt("jlsg_qianchong")}###令一名角色回复2点体力或摸其体力上限张牌`)
						.set("ai", target => {
							let player = get.player();
							const jlsgAi = lib.jlsg.ai;
							let eff = jlsgAi.aiSupportScore(player, target, "recover", 2) + jlsgAi.aiSupportScore(player, target, "draw", target.maxHp) * 0.6;
							return jlsgAi.aiTargetScore(player, target, "support") + eff;
						})
						.forResult();
					if (!result.bool) {
						return;
					}
					let target = result.targets[0];
					let result2;
					if (target.isHealthy()) {
						result2 = {
							index: 1,
						};
					} else {
						let eff = get.recoverEffect(target, player, player);
						if (target.getDamagedHp() >= 2) {
							eff += 0.58 * eff;
						}
						let eff2 = get.attitude(player, target) * target.maxHp;
						let choice = eff > eff2 ? 0 : 1;
						result2 = await player
							.chooseControlList([`令${get.translation(target)}回复2点体力`, `令${get.translation(target)}摸${get.cnNumber(target.maxHp)}张牌`])
							.set("ai", () => get.event().choice)
							.set("choice", choice)
							.forResult();
						if (result2.control == "cancel2") {
							return;
						}
					}
					event.result = {
						bool: true,
						targets: [target],
						cost_data: result2.index,
					};
				},
				async content(event, trigger, player) {
					let target = event.targets[0];
					if (get.attitude(player, target) > 0 && target.ai.shown > player.ai.shown) {
						player.addExpose(0.2);
					}
					if (event.cost_data == 0) {
						await target.recover(2, player);
					} else {
						await target.draw(target.maxHp, player);
					}
				},
			},
			black: {
				audio: "jlsg_qianchong",
				trigger: { global: "phaseEnd" },
				priority: 0.9,
				filter(event, player) {
					let evts = player.getHistory("useCard", e => get.color(e.card) == "black");
					return evts.length == 1;
				},
				async cost(event, trigger, player) {
					let result = await player
						.chooseTarget(`###${get.prompt("jlsg_qianchong")}###令一名角色失去2点体力或弃置其体力上限张牌`)
						.set("ai", target => {
							let player = get.player();
							const jlsgAi = lib.jlsg.ai;
							return jlsgAi.aiDamageScore(player, target, 2) + jlsgAi.aiCardsValue(target.getCards("he"), player) * 0.1 + jlsgAi.aiTargetScore(player, target, "attack") * 0.2;
						})
						.forResult();
					if (!result.bool) {
						return;
					}
					let target = result.targets[0];
					let result2;
					if (target.countCards("he") == 0) {
						result2 = {
							index: 0,
						};
					} else {
						let eff = 1.4 * get.effect(target, { name: "losehp" }, target, target) * (get.attitude(player, target) - 1);
						let eff2 = (get.attitude(player, target) - 1) * -Math.min(target.countCards("he"), target.maxHp);
						let choice = eff > eff2 ? 0 : 1;
						result2 = await player
							.chooseControlList([`令${get.translation(target)}失去2点体力`, `令${get.translation(target)}弃置${get.cnNumber(target.maxHp)}张牌`])
							.set("ai", () => get.event().choice)
							.set("choice", choice)
							.forResult();
						if (result2.control == "cancel2") {
							return;
						}
					}
					event.result = {
						bool: true,
						targets: [target],
						cost_data: result2.index,
					};
				},
				async content(event, trigger, player) {
					let target = event.targets[0];
					if (get.attitude(player, target) < 0 && target.ai.shown > player.ai.shown) {
						player.addExpose(0.3);
					}
					if (event.cost_data == 0) {
						await target.loseHp(2);
					} else {
						await target.chooseToDiscard(target.maxHp, "he", true);
					}
				},
			},
			extra: {
				forced: true,
				locked: false,
				trigger: { global: "phaseEnd" },
				filter(event, player) {
					let evts = player.getHistory("useSkill");
					return !event.skill && evts.some(e => e.skill == "jlsg_qianchong_red") && evts.some(e => e.skill == "jlsg_qianchong_black");
				},
				popup: false,
				async content(event, trigger, player) {
					game.log(player, "获得了一个额外回合");
					player.insertPhase(event.name);
				},
			},
		},
		ai: {
			effect: {
				player_use(card, player, target) {
					if (_status.currentPhase != player) {
						return;
					}
					let color = get.color(card);
					if (!color) {
						return;
					}
					let cnt = player.getHistory("useCard", e => get.color(e) == color).length;
					if (cnt == 0) {
						return [1, 8];
					} else if (cnt == 1) {
						let color2 = color == "red" ? "black" : "red";
						let cnt2 = player.getHistory("useCard", e => get.color(e) == color2).length;
						if (get.event().getParent("phase").skill || cnt2 > 1) {
							return;
						}
						return [1, -8];
					}
				},
			},
			pretao: true,
		},
	},
	jlsg_shangjian: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseDiscardBegin" },
		filter(event, player) {
			return player.countCards("h") > player.getHandcardLimit();
		},
		forced: true,
		async content(event, trigger, player) {
			let num = player.countCards("h") - player.getHandcardLimit();
			let num0 = num;
			let list = [];
			while (num > 0) {
				let select = [1, num];
				if (game.filterPlayer(p => p != player && !list.map(i => i[0]).includes(p)).length == 1) {
					select = num;
				}
				let result = await player
					.chooseCardTarget({
						forced: true,
						// 只剩最后一名接收者时强制一次交完全部剩余牌
						selectCard: select,
						filterCard(card, player) {
							const list = get.event().list;
							return !list
								.map(i => i[1])
								.flat()
								.includes(card);
						},
						filterTarget(card, player, target) {
							const list = get.event().list;
							return player != target && !list.map(i => i[0]).includes(target);
						},
						ai1(card) {
							if (card.name == "du") {
								return 20;
							}
							if (ui.selected.cards.some(c => c.name == "du")) {
								return -10;
							}
							return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
						},
						ai2(target) {
							const player = get.event().player,
								att = get.attitude(player, target);
							if (ui.selected.cards.some(c => c.name == "du") && !target.hasSkillTag("nodu")) {
								return -20 * att;
							}
							return att * 2 - target.countCards("h") * 0.1;
						},
						prompt: `尚俭：将${get.cnNumber(num0)}张手牌分配给其他角色`,
						prompt2: num == num0 ? null : `剩余${get.cnNumber(num)}张`,
					})
					.set("list", list)
					.forResult();
				if (!result.bool) {
					return;
				}
				list.push([result.targets[0], result.cards]);
				player.addGaintag(result.cards, "olsujian_given");
				num -= result.cards.length;
			}
			let cards = list.map(i => i[1]).flat();
			await game
				.loseAsync({
					gain_list: list,
					player: player,
					cards: cards,
					giver: player,
					animate: "giveAuto",
				})
				.setContent("gaincardMultiple");
			player
				.when({ player: "phaseDiscardEnd" })
				.filter(evt => evt == trigger)
				.then(async (event, trigger, player) => {
					await player.draw(cards.length);
				});
		},
	},
	jlsg_yanjiao: {
		onremove: true,
		audio: "ext:极略/audio/skill:2",
		onChooseToUse(event) {
			if (game.online) {
				return;
			}
			const player = event.player,
				record = player.getStorage("jlsg_yanjiao", Array.from({ length: 5 })).slice(),
				hs = player.getCards("h");
			const numberList = {},
				suitList = {};
			for (let card of hs) {
				const number = get.number(card, player),
					suit = get.suit(card, player);
				numberList[number] ??= 0;
				numberList[number]++;
				suitList[suit] ??= [];
				suitList[suit].push(number);
			}
			if (hs.length && !record[0]) {
				let list = Math.max(...Object.keys(numberList).map(i => Number(i)));
				if (!isNaN(list)) {
					record[0] = list;
				}
			}
			if (hs.length > 1 && !record[1]) {
				let list = Object.keys(numberList)
					.map(i => Number(i))
					.filter(num => numberList[num] > 1);
				if (list.length) {
					record[1] = list;
				}
			}
			if (hs.length > 2 && !record[2]) {
				let list = Object.keys(suitList).filter(suit => suitList[suit].length > 2);
				if (list.length) {
					record[2] = list;
				}
			}
			if (hs.length > 3 && !record[3]) {
				let list = Object.keys(numberList)
					.map(i => Number(i))
					.unique()
					.reduce((total, v, _, arr) => {
						let listx = Array.from({ length: 4 }, (_, i) => v + i);
						if (listx.every(i => arr.includes(i))) {
							total.add(listx);
						}
						return total;
					}, []);
				if (list.length) {
					record[3] = list;
				}
			}
			if (hs.length > 4 && !record[4]) {
				let list = Object.entries(suitList).map(info => [info[0], info[1].unique()]),
					list2 = {};
				for (let info of list) {
					const [suit, numbers] = info;
					list2[suit] = numbers.reduce((total, v, _, arr) => {
						let listx = Array.from({ length: 5 }, (_, i) => v + i);
						if (listx.every(i => arr.includes(i))) {
							total.add(listx);
						}
						return total;
					}, []);
				}
				if (Object.values(list2).flat().length) {
					record[4] = list2;
				}
			}
			event.set(
				"jlsg_yanjiao",
				record.map(i => (typeof i == "boolean" ? false : i))
			);
		},
		enable: "phaseUse",
		filter(event, player) {
			return (event.jlsg_yanjiao || []).filter(i => i).length;
		},
		selectCard: [1, 5],
		filterCard(card, player) {
			return get.info("jlsg_yanjiao").mayValid(ui.selected.cards.slice().concat(card));
		},
		complexCard: true,
		check(card) {
			return 10 - get.value(card);
		},
		filterTarget(_, player, target) {
			if (!get.info("jlsg_yanjiao").isValid(ui.selected.cards)) {
				return false;
			}
			return player != target && ui.selected.cards.every(card => lib.filter.canBeGained(card, target, player));
		},
		filterOk() {
			return get.info("jlsg_yanjiao").isValid(ui.selected.cards);
		},
		discard: false,
		lose: false,
		delay: false,
		async content(event, trigger, player) {
			const num = event.cards.length,
				target = event.target,
				storage = player.getStorage("jlsg_yanjiao", Array.from({ length: 5 }));
			storage[num - 1] = true;
			if (!storage[5]) {
				storage[5] = true;
				player.when({ player: "phaseUseAfter", global: "phaseAfter" }).then(async (event, trigger, player) => {
					player.setStorage("jlsg_yanjiao", Array.from({ length: 5 }), true);
				});
			}
			player.setStorage("jlsg_yanjiao", storage, true);
			await player.give(event.cards, target);
			await player.draw(num);
			if (player.hasMark("jlsg_xingshen")) {
				let result = await player.chooseBool(`是否对${get.translation(target)}造成${num}点伤害？`, get.damageEffect(target, player, player) > 0).forResult();
				if (result.bool) {
					await target.damage(num);
				}
			}
		},
		isValid(cards) {
			const player = get.player();
			const hs = player.getCards("h");
			if (player.getStorage("jlsg_yanjiao", Array.from({ length: 5 }))[cards.length - 1]) {
				return false;
			}
			let nums;
			switch (cards.length) {
				case 1:
					return hs.every(c => get.number(c, player) <= get.number(cards[0], player));
				case 2: {
					let number = get.number(cards[0], player);
					return cards.every(card => get.number(card, player) == number);
				}
				case 3: {
					let suit = get.suit(cards[0], player);
					return cards.every(card => get.suit(card, player) == suit);
				}
				case 4:
					nums = cards.map(c => get.number(c, player)).sort((a, b) => a - b);
					return nums.every((n, i) => n - nums[0] == i);
				case 5: {
					let suit = get.suit(cards[0], player);
					if (cards.some(card => get.suit(card, player) != suit)) {
						return false;
					}
					nums = cards.map(c => get.number(c, player)).sort((a, b) => a - b);
					return nums.every((n, i) => n - nums[0] == i);
				}
				default:
					return false;
			}
		},
		mayValid(cards) {
			if (get.info("jlsg_yanjiao").isValid(cards)) {
				return true;
			}
			const event = get.event();
			const player = event.player,
				record = event.jlsg_yanjiao || [];
			const [one, two, three, four, five] = record;
			if (typeof one == "number" && cards.length == 1 && get.number(cards[0], player) == one) {
				return true;
			}
			const numbers = [...new Set(cards.map(card => get.number(card, player)))],
				suits = [...new Set(cards.map(card => get.suit(card, player)))];
			if (cards.length <= 2 && two && numbers.length == 1 && two.includes(numbers[0])) {
				return true;
			}
			if (cards.length <= 3 && three && suits.length == 1 && three.includes(suits[0])) {
				return true;
			}
			if (cards.length <= 4 && four && numbers.length == cards.length && four.some(info => numbers.every(num => info.includes(num)))) {
				return true;
			}
			if (cards.length <= 5 && five && suits.length == 1 && numbers.length == cards.length && five[suits[0]]?.some(info => numbers.every(num => info.includes(num)))) {
				return true;
			}
			return false;
		},
		ai: {
			order: 7,
			result: {
				target(player, target) {
					if (!player.hasMark("jlsg_xingshen")) {
						return 2;
					}
					return get.attitude(player, target) >= 0 ? 2 : -1;
				},
			},
		},
	},
	jlsg_xingshen: {
		audio: "ext:极略/audio/skill:2",
		intro: {
			content: "mark",
		},
		trigger: { player: "damageEnd" },
		filter(event, player) {
			return event.num > 0;
		},
		getIndex(event, player) {
			return event.num;
		},
		forced: true,
		async content(event, trigger, player) {
			await player.draw(2);
			if (!player.hasMark("jlsg_xingshen")) {
				await player.recover();
				player.addMark("jlsg_xingshen");
				const phase = trigger.getParent("phase");
				player
					.when({ player: ["phaseEnd", "phaseAfter"] })
					.filter(evt => evt !== phase)
					.then(async (event, trigger, player) => {
						player.removeMark("jlsg_xingshen");
					});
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

	jlsg_jianzheng: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCardToPlayer" },
		filter(event, player) {
			if (player.hasSkill("jlsg_jianzheng_used") || !event.isFirstTarget) {
				return false;
			}
			let history = player.hasHistory("useSkill", evt => {
				if (evt.skill != "jlsg_jianzheng") {
					return false;
				}
				return evt.event.getParent("useCard") == event.getParent("useCard");
			});
			if (history) {
				return false;
			}
			if (!player.canCompare(event.player)) {
				return false;
			}
			let info = get.info(event.card);
			if (info.multitarget) {
				return false;
			}
			if (info.filterAddedTarget) {
				return false;
			}
			return event.player != player && ["basic", "trick"].includes(get.type(event.card));
		},
		check(event, player) {
			const targets = event.targets.slice().removeArray(event.excluded);
			const info1 = targets.map(target => get.effect(target, event.card, event.player, player)),
				info2 = game.filterPlayer().map(target => get.effect(target, event.card, event.player, player));
			if (info1.every(num => num >= 0)) {
				return false;
			}
			let effect = info1.reduce((sum, num) => sum + num, 0),
				effect2 = info2.reduce((sum, num) => sum + (num > 0 ? num : 0), 0);
			if (!targets.includes(player)) {
				effect2 += get.effect(player, event.card, event.player, player) * 0.8;
			}
			if (player.countCards("h") === 1) {
				effect2 *= 0.5;
			}
			return effect2 > effect;
		},
		prompt(event, player) {
			return `是否对${get.translation(event.player)}发动【谏征】与其拼点？)`;
		},
		prompt2(event, player) {
			return `若你赢，你可以修改${get.translation(event.card)}的结算目标,否则你也成为此牌的目标，且此技能本回合失效`;
		},
		logTarget: "player",
		async content(event, trigger, player) {
			const result1 = await player
				.chooseToCompare(trigger.player)
				.set("small", get.effect(player, trigger.card, trigger.player, player) > 0)
				.forResult();
			if (result1.bool) {
				const result2 = await player
					.chooseTarget(`谏征：请选择${get.translation(trigger.card)}的结算目标`)
					.set("selectTarget", [0, game.countPlayer()])
					.set("filterTarget", () => true)
					.set("ai", target => {
						const source = get.event().source,
							player = get.player(),
							card = get.event().card;
						return get.effect(target, card, source, player);
					})
					.set("source", trigger.player)
					.set("card", trigger.card)
					.forResult();
				if (result2.bool) {
					result2.targets.sortBySeat(_status.currentPhase);
					trigger.getParent().targets.addArray(result2.targets);
					trigger.getParent().excluded.addArray(game.filterPlayer(i => !result2.targets.includes(i)));
					if (result2.targets.length) {
						trigger.player.line(result2.targets);
						game.log(player, "将", trigger.card, "的结算目标改为", result2.targets);
					} else {
						player.line(trigger.targets);
						game.log(player, "取消了", trigger.card, "的所有结算目标");
					}
				}
			} else {
				if (!trigger.getParent().targets.includes(player)) {
					trigger.getParent().targets.add(player);
					trigger.player.line(player);
					game.log(player, "成为", trigger.card, "的额外目标");
				}
				player.addTempSkill("jlsg_jianzheng_used");
			}
		},
		ai: {
			threaten: 0.9,
			expose: 0.25,
		},
		subSkill: {
			used: {
				sub: true,
				temp: true,
				charlotte: true,
				mark: true,
				marktext: "谏",
				intro: {
					content: "本回合“谏征”失效",
				},
			},
		},
	},
	jlsg_tianbian: {
		audio: "ext:极略/audio/skill:2",
		enable: ["chooseToUse", "chooseToRespond"],
		trigger: { global: ["chooseToCompareBegin"] },
		hiddenCard(player, name) {
			if (player != _status.currentPhase && get.type(name) == "basic" && lib.inpile.includes(name)) {
				return true;
			}
		},
		filter(event, player) {
			if (event.name == "chooseToCompare") {
				if (!player.countCards("h")) {
					return false;
				}
				if (player == event.player) {
					return true;
				}
				if (event.targets) {
					return event.targets.includes(player);
				}
				return player == event.target;
			}
			if (event.responded || player == _status.currentPhase || event.jlsg_tianbian) {
				return false;
			}
			return lib.inpile.some(i => get.type(i) == "basic" && event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event));
		},
		delay: false,
		async content(event, trigger, player) {
			const evt = trigger?.name == "chooseToCompare" ? trigger : event.getParent(2);
			evt.set("jlsg_tianbian", true);
			const cards = get.cards(3, true);
			const cardsx = game.createFakeCards(cards);
			player.directgains(cardsx, null, "jlsg_tianbian_hs");
			let str = "天辩：选择要",
				next;
			if (evt.name == "chooseToCompare") {
				str += "拼点的牌";
			} else {
				str += `${evt.name == "chooseToUse" ? "使用" : "打出"}的牌`;
			}
			if (evt.name != "chooseToCompare") {
				//使用|打出
				if (!_status.emptyEvent) {
					let next = game.createEvent("empty", false).setContent(async () => {});
					await next;
					_status.emptyEvent = next;
					game.broadcastAll(function (info) {
						_status.emptyEvent = info;
					}, _status.emptyEvent);
				}
				const args = { ...evt };
				args.originName = args.name;
				for (let i in { ..._status.emptyEvent }) {
					delete args[i];
				}
				for (let i in args) {
					if (args[i] === undefined) {
						delete args[i];
					}
				}
				args.selectTarget ??= [0, 0];
				args.filterTarget ??= false;
				//重新game.check()
				delete args.fakeforce;
				delete args._checked;
				next = player
					.chooseCardTarget(args)
					.set("ai1", card => {
						if (get.type(card) == "equip") {
							return 0;
						}
						const evt = get.event().getParent(3),
							player = get.event().player;
						if (evt.type == "phase" && !player.hasValueTarget(card, null, true)) {
							return 0;
						}
						if (evt && (evt.ai || evt.ai1)) {
							const tmp = get.event();
							try {
								_status.event = evt;
								return (evt.ai || evt.ai1)(card, player, evt);
							} finally {
								_status.event = tmp;
							}
						}
						return 1;
					})
					.set("ai2", target => {
						if (get.event().originName == "chooseToRespond") {
							return 1;
						}
						const player = get.player(),
							card = ui.selected.cards[0];
						return get.effect(target, card, player, player);
					});
			} else {
				//拼点
				const hs = player.getCards("h");
				next = player
					.chooseCard()
					.set("ai", (card, cards) => {
						const small = get.event().getParent().getTrigger().small,
							total = get.event().hs.concat(cards || []);
						if (small) {
							return Math.min(...total.map(c => get.number(c))) == get.number(card);
						}
						return Math.max(...total.map(c => get.number(c))) == get.number(card) && get.value(card) < 5;
					})
					.set("hs", hs.length <= 1 ? [] : hs);
			}
			//公共部分
			next.set("prompt", str);
			next.set("position", "s");
			next.set("filterCard", (card, player, event) => get.event().cards?.includes(card));
			next.set(
				"cards",
				cardsx.filter(card => {
					if (evt.name != "chooseToCompare") {
						if (get.type(card) != "basic") {
							return false;
						}
						if (player.hasSkill("aozhan") && card.name == "tao") {
							return evt.filterCard({ name: "sha", isCard: true, cards: [card] }, evt.player, evt) || evt.filterCard({ name: "shan", isCard: true, cards: [card] }, evt.player, evt);
						}
						return evt.filterCard(card, evt.player, evt);
					}
					return true;
				})
			);
			const result = await next.forResult();
			let card;
			if (result.bool) {
				card = cards.find(card => card.cardid === result.cards[0]._cardid);
			}
			game.deleteFakeCards(cardsx);
			if (evt.name != "chooseToCompare") {
				if (card) {
					let cardx = get.autoViewAs(card, card),
						name = card.name,
						aozhan = player.hasSkill("aozhan") && name == "tao";
					if (aozhan) {
						name = evt.filterCard(
							{
								name: "sha",
								isCard: true,
								cards: [card],
							},
							evt.player,
							evt
						)
							? "sha"
							: "shan";
					}
					if (evt.name == "chooseToUse") {
						evt.result = {
							bool: true,
							card: cardx,
							cards: [card],
							targets: result.targets,
						};
					} else {
						delete evt.result.skill;
						delete evt.result.used;
						evt.result.card = cardx;
						if (aozhan) {
							evt.result.card.name = name;
						}
						evt.result.cards = [card];
					}
					evt.redo();
					return;
				}
				evt.goto(0);
			} else {
				if (!card) {
					return;
				}
				trigger.fixedResult ??= {};
				trigger.fixedResult[player.playerid] = card;
				await game.cardsGotoOrdering(card);
			}
		},
		ai: {
			effect: {
				target(card, player, target, effect) {
					if (get.tag(card, "respondShan")) {
						return 0.7;
					}
					if (get.tag(card, "respondSha")) {
						return 0.7;
					}
				},
			},
			order: 11,
			respondShan: true,
			respondSha: true,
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
	jlsg_xuhe: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCard2" },
		filter(event, player) {
			if (!["basic", "trick"].includes(get.type(event.card))) {
				return false;
			}
			let targets = (event._targets || event.targets).slice();
			if (!targets.length) {
				return false;
			}
			if (event.player == player) {
				return player.isHealthy();
			} else {
				return player.isDamaged() && targets.includes(player);
			}
		},
		forced: true,
		async content(event, trigger, player) {
			let targets = (trigger._targets || trigger.targets).slice(),
				targetx = [player];
			if (trigger.player == player) {
				targetx = game.filterPlayer(cur => cur != player);
			}
			trigger.directHit.addArray(targetx);
			game.log(targetx, "无法响应", trigger.card);
			let drawCheck = player.hasHistory("gain", evt => {
				if (!evt.getParent() || evt.getParent().name != "draw") {
					return false;
				}
				return evt.getParent().skill == "jlsg_xuhe";
			});
			if (!drawCheck) {
				const drawNum = targets.length;
				player
					.when({ global: "useCardAfter" })
					.filter(evt => evt == trigger)
					.then(async (event, trigger, player) => {
						if (
							!player.hasHistory("gain", evt => {
								if (!evt.getParent() || evt.getParent().name != "draw") {
									return false;
								}
								return evt.getParent().skill == "jlsg_xuhe";
							})
						) {
							return player
								.chooseBool(`虚猲：是否摸${drawNum}张牌？`)
								.set("ai", (event, player) => {
									return get.effect(player, { name: "draw" }, player, player) * get.event().drawNum;
								})
								.set("drawNum", drawNum)
								.forResult();
						} else {
							event.finish();
						}
					})
					.then(async (event, trigger, player, result) => {
						if (result?.bool) {
							player.logSkill("jlsg_xuhe");
							await player.draw(drawNum).set("skill", "jlsg_xuhe");
						}
					});
			}
		},
		ai: {
			halfneg: true,
			directHit_ai: true,
			skillTagFilter(player, tag, arg) {
				if (tag == "directHit_ai") {
					if (!arg || !arg.card || !arg.target) {
						return false;
					}
					return player.isHealthy();
				} else if (tag == "halfneg") {
					return player.isDamaged();
				}
			},
		},
		global: ["jlsg_xuhe_globalAi"],
		subSkill: {
			globalAi: {
				sourceSkill: "jlsg_xuhe",
				sub: true,
				ai: {
					directHit_ai: true,
					skillTagFilter(player, tag, arg) {
						if (!game.hasPlayer(cur => cur.hasSkill("jlsg_xuhe"))) {
							return false;
						}
						if (!arg || !arg.card || !arg.target || arg.target == player) {
							return false;
						}
						return arg.target.hasSkill("jlsg_xuhe") && arg.target.isDamaged();
					},
				},
			},
		},
	},
	jlsg_zhukou: {
		audio: "ext:极略/audio/skill:2",
		direct: true,
		trigger: { global: "phaseUseEnd" },
		filter(event, player) {
			return player.hasHistory("useCard", evt => evt.getParent("phaseUse") == event) && game.hasPlayer(current => current != player);
		},
		async content(event, trigger, player) {
			if (!game.hasPlayer(current => current != player)) {
				return;
			}
			const func = () => {
				const event = get.event();
				const controls = [
					link => {
						const targets = game.filterPlayer();
						if (targets.length) {
							for (let i = 0; i < targets.length; i++) {
								const target = targets[i];
								target.classList.remove("selectable");
								target.classList.remove("selected");
								const counterNode = target.querySelector(".caption");
								if (counterNode) {
									counterNode.childNodes[0].innerHTML = ``;
								}
							}
							ui.selected.targets.length = 0;
							game.check();
						}
						return;
					},
				];
				event.controls = [ui.create.control(controls.concat(["清除选择", "stayleft"]))];
			};
			if (event.isMine()) {
				func();
			} else if (event.isOnline()) {
				event.player.send(func);
			}
			const sum = player
				.getHistory("useCard", evt => evt.getParent("phaseUse") == trigger)
				.map(evt => get.type2(evt.card))
				.unique().length;
			const result = await player
				.chooseTarget(`逐寇：是否分配至多${sum}点伤害？`, [1, sum], false)
				.set("filterTarget", (card, player, target) => target != player)
				.set("complexTarget", true)
				.set("ai", target => {
					if (!get.event().extraAIed) {
						get.event().extraAIed = true;
						const { player, sum, extraAI, check } = get.event();
						const bool = extraAI(check, player, sum);
					}
					return 0;
				})
				.set("check", target => {
					let damage = get.damageEffect(target, player, player);
					if (damage <= 0) {
						return 0;
					}
					if (ui.selected.targets.includes(target)) {
						damage = Math.log(damage) / Math.log(get.numOf(ui.selected.targets, target));
					}
					return damage;
				})
				//此流程修改自ai.basic.chooseTarget
				.set("extraAI", function (check, player, sum) {
					const range = [1, sum];
					let i, j, targets, targets2, effect;
					let ok = false;
					let iwhile = 100;
					while (iwhile--) {
						if (ui.selected.targets.length >= range[0]) {
							ok = true;
						}
						targets = game.filterPlayer(current => current != player);
						targets2 = targets.slice(0);
						let ix = 0;
						CacheContext.setCacheContext(new CacheContext({ lib, game, get }));
						CacheContext.setInCacheEnvironment(true);
						try {
							let checkix = check(targets[0], targets2);
							for (i = 1; i < targets.length; i++) {
								let checkixtmp = check(targets[i], targets2);
								if (checkixtmp > checkix) {
									ix = i;
									checkix = checkixtmp;
								}
							}
							if (check(targets[ix]) <= 0 && ok) {
								return;
							}
						} finally {
							CacheContext.setInCacheEnvironment(false);
							CacheContext.removeCacheContext();
						}
						targets[ix].classList.add("selected");
						ui.selected.targets.push(targets[ix]);
						game.check();
						if (ui.selected.targets.length >= range[0]) {
							ok = true;
						}
						if (ui.selected.targets.length == range[1]) {
							return true;
						}
					}
				})
				.set("custom", {
					add: {
						confirm(bool) {
							if (bool != true) {
								return;
							}
							const event = get.event().parent;
							if (event.controls) {
								event.controls.forEach(i => {
									if (i.innerText == "清除选择") {
										i.custom();
									}
									i.close();
								});
							}
							if (ui.confirm) {
								ui.confirm.close();
							}
							game.uncheck();
						},
						target() {
							if (ui.selected.targets.length) {
								return;
							}
							const targets = game.filterPlayer();
							if (targets.length) {
								for (let i = 0; i < targets.length; i++) {
									const target = targets[i];
									const counterNode = target.querySelector(".caption");
									if (counterNode) {
										counterNode.childNodes[0].innerHTML = ``;
									}
								}
							}
							if (!ui.selected.targets.length) {
								const evt = event.parent;
								if (evt.controls) {
									evt.controls[0].classList.add("disabled");
								}
							}
						},
					},
					replace: {
						target(target) {
							const event = get.event(),
								sum = get.event().sum;
							if (!event.isMine()) {
								return;
							}
							if (target.classList.contains("selectable") == false) {
								return;
							}
							if (ui.selected.targets.length >= sum) {
								return false;
							}
							target.classList.add("selected");
							ui.selected.targets.push(target);
							let counterNode = target.querySelector(".caption");
							const count = ui.selected.targets.filter(i => i == target).length;
							if (counterNode) {
								counterNode = counterNode.childNodes[0];
								counterNode.innerHTML = `×${count}`;
							} else {
								counterNode = ui.create.caption(`<span style="font-size:24px; font-family:xinwei; text-shadow:#FFF 0 0 4px, #FFF 0 0 4px, rgba(74,29,1,1) 0 0 3px;">×${count}</span>`, target);
								counterNode.style.right = "30px";
								counterNode.style.bottom = "15px";
							}
							const evt = event.parent;
							if (evt.controls) {
								evt.controls[0].classList.remove("disabled");
							}
							game.check();
						},
					},
				})
				.set("sum", sum)
				.forResult();
			if (result.bool) {
				if (!event.isMine()) {
					await game.delay();
				}
				const targets = result.targets;
				player.logSkill("jlsg_zhukou", targets);
				for (let i = 0; i < targets.length; i++) {
					await targets[i].damage("nocard");
					await game.delayx();
				}
			}
		},
		ai: {
			expose: 0.25,
		},
	},
	jlsg_duannian: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			return player.countDiscardableCards(player, "h");
		},
		check(event, player) {
			if (player.isDamaged()) {
				return !lib.jlsg.ai.aiNeedDefend(player) && get.recoverEffect(player, player, player) > 0;
			}
			if (event.player == player) {
				return player.countCards("h", card => player.hasValueTarget(card)) < 3;
			}
			return player.getCards("h").reduce((v, c) => v + get.value(c, player), 0) / player.countCards("h") < 8;
		},
		prompt: "断念：是否弃置所有手牌并摸等量张牌？",
		async content(event, trigger, player) {
			const cards = player.getDiscardableCards(player, "h");
			await player.discard(cards);
			await player.draw(cards.length);
			let list = ["选项一", "选项二"],
				choiceList = ["使用一张牌", "回复1点体力"];
			const result = await player
				.chooseControl(list)
				.set("prompt", "断念：请选择一项")
				.set("choiceList", choiceList)
				.set("ai", () => get.event().choice)
				.set(
					"choice",
					(function () {
						let num = player
							.getCards("h")
							.map(c => player.getUseValue(c))
							.sort((a, b) => b - a)[0];
						let recover = get.recoverEffect(player, player, player);
						if (recover > num) {
							return "选项二";
						}
						return "选项一";
					})()
				)
				.forResult();
			if (result.control == "选项一") {
				await player.chooseToUse();
			} else {
				await player.recover(1);
			}
		},
	},
	jlsg_jingce: {
		audio: "ext:极略/audio/skill:2",
		onremove: true,
		locked: false,
		mod: {
			cardUsable(card, player, num) {
				if (get.name(card, player) == "sha") {
					return num + (player.storage?.jlsg_jingce?.sha || 0);
				}
			},
		},
		mark: true,
		intro: {
			mark(dialog, storage, player, evt, skill) {
				let list2 = [get.info(skill).countShaUsable(player), 2 + (player.storage?.[skill]?.draw || 0)];
				let drawCheck = player.getAllHistory("gain", evt => {
					return evt.getParent(2).name == "phaseDraw";
				});
				if (drawCheck.length) {
					drawCheck = drawCheck[drawCheck.length - 1].cards.length;
				}
				if (list2[1] < drawCheck) {
					list2[1] = drawCheck;
				}
				dialog.addText(`出杀次数(${list2[0]})`);
				dialog.addText(`摸牌阶段摸牌数(${list2[1]})`);
			},
		},
		trigger: { player: "useCardAfter" },
		countShaUsable(player) {
			const card = get.autoViewAs({ name: "sha" }),
				name = "cardUsable";
			let num = get.info(card).usable,
				skills = [];
			if (typeof num == "function") {
				num = num(card, player);
			}
			if (typeof player.getModableSkills == "function") {
				skills = player.getModableSkills();
			} else if (typeof player.getSkills == "function") {
				skills = player.getSkills().concat(get.info("global"));
				game.expandSkills(skills);
				skills = skills.filter(function (skill) {
					let info = get.info(skill);
					return info && info.mod;
				});
				skills.sort((a, b) => get.priority(a) - get.priority(b));
			}
			const arg = [card, player, num];
			skills.forEach(value => {
				const mod = get.info(value).mod[name];
				if (!mod) {
					return;
				}
				const result = mod.call(game, ...arg);
				if (!result || result === Infinity) {
					return;
				}
				if (typeof arg[arg.length - 1] != "object") {
					arg[arg.length - 1] = result;
				}
			});
			return arg[arg.length - 1];
		},
		checkList(event) {
			const list = [0, 0, 0],
				player = event.player;
			player.setStorage("jlsg_jingce", player.storage.jlsg_jingce ?? { draw: 0, sha: 0 }, true);
			const num = player.getHistory("useCard", evt => {
					return evt.getParent("phaseUse") == event.getParent("phaseUse");
				}).length,
				list2 = [get.info("jlsg_jingce").countShaUsable(player), 2 + (player.storage?.jlsg_jingce?.draw || 0), player.maxHp];
			let drawCheck = player.getAllHistory("gain", evt => {
				return evt.getParent(2).name == "phaseDraw";
			});
			if (drawCheck.length) {
				drawCheck = drawCheck[drawCheck.length - 1].cards.length;
			}
			if (list2[1] < drawCheck) {
				list2[1] = drawCheck;
			}
			for (let i = 0; i < 3; i++) {
				if (list2[i] == num) {
					list[i] = list2[i];
				}
			}
			return [list2, list];
		},
		filter(event, player) {
			if (!player.isPhaseUsing() || player.hasSkill("jlsg_jingce_used")) {
				return false;
			}
			let checkList = get.info("jlsg_jingce").checkList(event)[1];
			return (checkList ?? []).filter(i => i).length;
		},
		async cost(event, trigger, player) {
			const [numList, checkList] = get.info(event.skill).checkList(trigger);
			const choiceList = [`使用【杀】次数(${numList[0]})`, `摸牌阶段摸牌数(${numList[1]})`, `体力上限(${numList[2]})`],
				dialog = ui.create.dialog("是否发动【精策】", "hidden");
			dialog.forcebutton = true;
			for (let i = 0; i < checkList.length; i++) {
				let str = choiceList[i];
				if (checkList[i]) {
					choiceList[i] = str.slice(0, -1) + `<span class='yellowtext'>+1</span>` + str.slice(-1);
				} else {
					choiceList[i] = '<span style="opacity:0.5">' + str + "</span>";
				}
				dialog.add('<div class="popup text" style="width:calc(100% - 10px);display:inline-block">' + choiceList[i] + "</div>");
			}
			event.result = await player
				.chooseBool()
				.set("dialog", dialog)
				.set("ai", (event, player) => !lib.jlsg.ai.aiNeedDefend(player))
				.forResult();
		},
		async content(event, trigger, player) {
			const checkList = get.info(event.name).checkList(trigger)[1];
			player.setStorage("jlsg_jingce", player.storage.jlsg_jingce ?? { draw: 0, sha: 0 }, true);
			if (checkList[0]) {
				player.storage.jlsg_jingce.sha++;
			}
			if (checkList[1]) {
				player.storage.jlsg_jingce.draw++;
			}
			if (checkList[2]) {
				player.gainMaxHp(1);
			}
			player.markSkill("jlsg_jingce");
			await player.draw(2);
			player.addTempSkill(event.name + "_used", { player: "phaseUseAfter" });
		},
		group: ["jlsg_jingce_effect"],
		subSkill: {
			used: {
				charlotte: true,
			},
			effect: {
				charlotte: true,
				trigger: { player: "phaseDrawBegin2" },
				filter(event, player) {
					return !event.numFixed && player.getStorage("jlsg_jingce", { draw: 0 }).draw > 0;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.getStorage("jlsg_jingce", { draw: 0 }).draw || 0;
				},
			},
		},
	},
	jlsg_guanxu: {
		init(player, skill) {
			if (!player.hasStorage(skill) || typeof player.getStorage(skill) !== "number") {
				player.setStorage(skill, Math.floor(get.event().getRand(skill) * 8 + 1), true);
			}
		},
		onremove: true,
		mark: true,
		marktext: "虚",
		intro: {
			content(storage, player, skill) {
				return get.skillInfoTranslation(skill, player);
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return event.player.hasCards("h") && player.getStorage("jlsg_guanxu", 0) > 0;
		},
		prompt(event, player) {
			return `观虚：是否观看${get.translation(event.player)}的手牌？`;
		},
		prompt2(event, player) {
			let str = get.skillInfoTranslation("jlsg_guanxu", player).slice(22, -1);
			if (str.includes("X")) {
				str = str.slice(0, -7).replace("X", event.player.getHp().toString());
			}
			return str;
		},
		logTarget(event) {
			return event.player;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				target = event.player;
			if (get.attitude(player, target) >= 0) {
				return true;
			}
			return !jlsgAi.aiNeedDefend(player) && target.countCards("hej") > 2;
		},
		async content(event, trigger, player) {
			const storage = player.getStorage(event.name, 0),
				hs = trigger.player.getCards("h");
			let str = get.skillInfoTranslation("jlsg_guanxu", player).slice(25, -1);
			if (storage == 1) {
				str = str.slice(0, -7).replace("X", trigger.player.getHp().toString());
			}
			for (let i of hs) {
				i.addKnower(player);
			}
			const func = () => {
				const event = get.event();
				event.controls = [ui.create.control([link => ui.click.cancel(), "取消"])];
			};
			if (storage > 2 && storage < 7) {
				if (event.isMine()) {
					func();
				} else if (event.isOnline()) {
					event.player.send(func);
				}
			}
			const { getInfo, effects } = get.info(event.name);
			const result = await player
				.chooseButton({
					createDialog: ["观虚", get.translation(trigger.player) + "的手牌", hs, str],
					selectButton() {
						const {
							storage,
							info: { num },
						} = get.event();
						if (storage > 2 && storage < 6) {
							return [0, num];
						}
						return [1, num];
					},
					filterButton(button) {
						const {
							storage,
							info: { cards },
						} = get.event();
						if (!cards.includes(button.link)) {
							return false;
						}
						if (storage > 2 && storage < 6) {
							if (cards.includes(button.link) && !ui.selected.buttons.includes(button)) {
								button.classList.add("selected");
								ui.selected.buttons.add(button);
							}
							return false;
						}
						return true;
					},
					complexSelect: true,
					ai(button) {
						const { player, target, storage } = get.event();
						const att = get.attitude(player, target),
							value = get.value(button.link, target);
						if (storage === 1) {
							if (att < 0) {
								return value;
							}
						} else if (storage === 2) {
							if (att > 0) {
								return 8 - value;
							}
						} else if (storage === 7) {
							let sha = get.autoViewAs({ name: "sha", isCard: true }, []);
							if (game.hasPlayer(current => current != target && get.effect(target, sha, current, player) > 0)) {
								return value;
							}
						} else if (storage === 8) {
							let damage = get.damageEffect(target, undefined, player, "thunder"),
								result = {
									card: button.link,
									name: button.link.name,
									number: get.number(button.link),
									suit: get.suit(button.link),
									color: get.color(button.link),
								};
							if (lib.card.shandian.judge(button.link) < 0) {
								result.bool = false;
							} else if (lib.card.shandian.judge(button.link) > 0) {
								result.bool = true;
							} else {
								result.bool = null;
							}
							get.event().cardname = "shandian";
							game.checkMod(target, result, "judge", target);
							delete get.event().cardname;
							if (result.bool && damage >= 0) {
								if (att > 0) {
									return 8 - value;
								}
								return value + damage;
							}
							if (att < 0) {
								return value;
							}
						}
						return 0;
					},
					filterOk() {
						const { player, target, storage } = get.event();
						if (_status.connectMode && !player.isAuto) {
							return true;
						} else if (!_status.auto) {
							return true;
						}
						const att = get.attitude(player, target);
						if (storage === 3) {
							let skills = target.getSkills(null, false, false).filter(i => {
								let info = get.info(i);
								return info && !info.charlotte && !info.persevereSkill;
							});
							if (skills.length) {
								if (att > 0 && skills.some(i => get.info(i).ai?.nag)) {
									return true;
								}
							}
							if (att < 0) {
								return true;
							}
							return false;
						} else if (storage === 4 || storage === 6) {
							return att > 0;
						} else if (storage === 5) {
							return att < 0;
						}
						return true;
					},
				})
				.set("custom", {
					add: {
						confirm(bool) {
							if (typeof bool !== "boolean") {
								return;
							}
							const event = get.event().parent;
							if (event.controls) {
								event.controls.forEach(i => i.close());
							}
							if (ui.confirm) {
								ui.confirm.close();
							}
							game.uncheck();
						},
					},
					replace: {},
				})
				.set("target", trigger.player)
				.set("storage", storage)
				.set("info", getInfo(player, trigger.player))
				.forResult();
			if (result.bool) {
				game.log("本次效果为：", str);
				const cards = result.links;
				await effects(player, trigger.player, cards);
			} else {
				await game.delayx();
			}
			player.setStorage(event.name, Math.floor(event.getRand(event.name) * 8 + 1), true);
		},
		getInfo(player, target) {
			const storage = player.getStorage("jlsg_guanxu", 0),
				hs = target.getCards("h");
			let cards = [],
				num = 0;
			if (storage === 1) {
				cards = target.getGainableCards(player, "h");
				num = target.getHp();
			} else if (storage === 2) {
				cards = target.getDiscardableCards(player, "h");
				num = 1;
			} else if (storage === 3) {
				let cards2 = target.getDiscardableCards(player, "h");
				let max = Math.max(...cards2.map(i => get.number(i)));
				cards = cards2.filter(i => get.number(i) == max);
				num = cards.length;
			} else if (storage === 4) {
				let cards2 = target.getDiscardableCards(player, "h");
				let min = Math.min(...cards2.map(i => get.number(i)));
				cards = cards2.filter(i => get.number(i) == min);
				num = cards.length;
			} else if (storage === 5) {
				let cards2 = target.getDiscardableCards(player, "h");
				let map = cards2.reduce((list, card) => {
					let suit = get.suit(card);
					if (!list[suit]) {
						list[suit] = 0;
					}
					list[suit]++;
					return list;
				}, {});
				let min = Math.min(...Object.values(map));
				cards = cards2.filter(i => map[get.suit(i)] == min);
				num = cards.length;
			} else if (storage === 6) {
				let cards2 = target.getDiscardableCards(player, "h");
				let map = cards2.reduce((list, card) => {
					let suit = get.suit(card);
					if (!list[suit]) {
						list[suit] = 0;
					}
					list[suit]++;
					return list;
				}, {});
				let max = Math.max(...Object.values(map));
				cards = cards2.filter(i => map[get.suit(i)] == max);
				num = cards.length;
			} else if (storage === 7 || storage === 8) {
				cards = hs;
				num = cards.length;
			}
			return { cards, num };
		},
		async effects(player, target, cards) {
			const storage = player.getStorage("jlsg_guanxu", 0);
			if (storage > 1 && storage < 7) {
				await target.discard(cards);
			}
			if (storage === 1) {
				await player.gain({ target, cards, animate: "giveAuto", log: true });
			} else if (storage === 2) {
				await target.gainMaxHp(1);
				await target.recover(1);
			} else if (storage === 3) {
				const skills = target.getSkills(null, false, false).filter(i => {
					if (!lib.translate[i] || !lib.translate[i + "_info"]) {
						return false;
					}
					let info = get.info(i);
					return info && !info.charlotte && !info.persevereSkill;
				});
				if (skills.length) {
					const buttons = skills.map(i => [i, '<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【' + get.translation(i) + "】</div><div>" + lib.translate[i + "_info"] + "</div></div>"]);
					const result = await player
						.chooseButton({
							createDialog: [get.translation(target) + "的技能", [buttons, "textbutton"]],
							ai(button) {
								const source = get.event().source;
								return get.attitude(get.player(), source) < 0 ? lib.jlsg.ai.aiSkillValue(button.link, source) : -(get.info(button.link).ai?.neg || 0);
							},
							forced: true,
						})
						.set("source", target)
						.forResult();
					if (result.bool) {
						target.popup(result.links[0]);
						target.tempBanSkill(result.links[0]);
					}
				}
			} else if (storage === 4) {
				const characterList = lib.jlsg.characterList.slice().randomSort();
				for (const current of game.filterPlayer2()) {
					characterList.removeArray(get.nameList(current));
				}
				const map = {};
				for (const name of characterList) {
					const skills = (get.character(name).skills || []).filter(skill => !lib.jlsg.skillDisabled(skill, player));
					if (skills.length) {
						map[name] = skills.randomGet();
					}
					if (Object.keys(map).length >= 3) {
						break;
					}
				}
				const result = await target
					.chooseButton({
						createDialog: ["选择要获得的技能", [Object.entries(map).map(i => [i[1], i[0]]), "skill"]],
						ai(button) {
							return lib.jlsg.ai.aiSkillValue(button.link, get.player());
						},
						forced: true,
					})
					.forResult();
				if (result?.bool && result.links?.length) {
					let add = [Object.keys(map).find(name => map[name] === result.links[0])];
					await lib.jlsg.changeCharacter(player, add, [], false);
					await target.addSkills(result.links);
				}
			} else if (storage === 5) {
				if (cards.every(i => get.color(i) == "black")) {
					await target.loseMaxHp(1);
				}
			} else if (storage === 6) {
				await target.draw(cards.length * 2);
			} else if (storage === 7) {
				const result = await player
					.chooseTarget("###选择一名角色令其获得" + get.translation(cards) + "###且可以视为对" + get.translation(target) + "使用一张“杀”")
					.set("source", target)
					.set("cardx", cards[0])
					.set("filterTarget", (card, player, target) => target != get.event().source)
					.set("ai", target => {
						const sha = get.autoViewAs({ name: "sha", isCard: true }, []),
							jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiTargetScore(player, target, "attack") + get.effect(get.event().source, sha, target, player) + jlsgAi.aiCardsValue(get.event().cardx ? [get.event().cardx] : [], target) * 0.1;
					})
					.forResult();
				if (result.bool) {
					const targetx = result.targets[0];
					await targetx.gain(cards, target, "give");
					const sha = get.autoViewAs({ name: "sha", isCard: true }, []);
					if (targetx.canUse(sha, target, false)) {
						await targetx.useCard(sha, target);
					}
				}
			} else if (storage === 8) {
				await target.lose(cards, ui.cardPile, "insert");
				game.log(player, "将", target, "的一张手牌置于牌堆顶");
				await target.executeDelayCardEffect("shandian");
			}
		},
		ai: {
			expose: 0.25,
		},
	},
	jlsg_yashi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "damageEnd" },
		getIndex(event, player) {
			return event.num;
		},
		filter(event, player) {
			return event.num > 0;
		},
		check(event, player) {
			return event.num > 0 && !lib.jlsg.ai.aiNeedDefend(player);
		},
		prompt(event, player) {
			return "雅士：是否摸两张牌？";
		},
		prompt2(event, player) {
			let str = "然后可以";
			if (player.hasSkill("jlsg_guanxu", null, false, false)) {
				str += "重置“观虚”";
			} else {
				str += "获得“观虚”";
			}
			return str;
		},
		async content(event, trigger, player) {
			await player.draw(2);
			let result;
			if (!player.hasSkill("jlsg_guanxu", null, false, false)) {
				result = await player
					.chooseBool("是否获得技能“观虚”？")
					.set("ai", (event, player) => !lib.jlsg.ai.aiNeedDefend(player))
					.forResult();
			} else {
				result = await player
					.chooseBool(`###是否重置“观虚”？###${get.skillInfoTranslation("jlsg_guanxu", player)}`)
					.set("ai", (event, player) => !lib.jlsg.ai.aiNeedDefend(player))
					.forResult();
			}
			if (!result.bool) {
				return;
			}
			if (!player.hasSkill("jlsg_guanxu", null, false, false)) {
				await player.addSkills("jlsg_guanxu");
			} else {
				let num2 = player.getStorage("jlsg_guanxu");
				player.setStorage(
					"jlsg_guanxu",
					Array.from({ length: 8 }, (v, i) => Number(i) + 1)
						.remove(num2)
						.randomGet(),
					true
				);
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
			threaten: 0.6,
		},
	},
	jlsg_tunan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			const target = event.player,
				next = event.player.getNext(),
				sha = get.autoViewAs({ name: "sha" }, []),
				shunshou = get.autoViewAs({ name: "shunshou" }, []);
			if (!target.canUse(sha, next, false) && !target.canUse(shunshou, next, false)) {
				return false;
			}
			return target.isIn() && target != next;
		},
		check(event, player) {
			const target = event.player,
				next = event.player.getNext(),
				sha = get.autoViewAs({ name: "sha" }, []),
				shunshou = get.autoViewAs({ name: "shunshou" }, []);
			return get.effect(next, sha, target, player) > 0 || get.effect(next, shunshou, target, player) > 0;
		},
		prompt(event, player) {
			const target = event.player,
				next = event.player.getNext();
			return `图南：是否令${get.translation(target)}对${get.translation(next)}使用一张无距离限制和不计入次数的【杀】或【顺手牵羊】？`;
		},
		logTarget: "player",
		async content(event, trigger, player) {
			const target = trigger.player,
				next = trigger.player.getNext(),
				list = ["sha", "shunshou"].filter(name => {
					const card = get.autoViewAs({ name }, []);
					return trigger.player.canUse(card, next, false);
				});
			if (!next.countGainableCards(trigger.player, "hej")) {
				list.remove("shunshou");
			}
			const result = await player
				.chooseControl(list)
				.set("prompt", `请选择${get.translation(target)}对${get.translation(next)}使用的牌`)
				.set("ai", () => get.event().choice)
				.set(
					"choice",
					(function () {
						const cards = list.map(name => {
							const card = get.autoViewAs({ name: name }, []);
							return get.effect(next, card, target, player);
						});
						let num = Math.max(...cards);
						return list[cards.indexOf(num)];
					})()
				)
				.forResult();
			if (result.control != "cancel2") {
				const card = get.autoViewAs({ name: result.control, isCard: true }, []);
				await target.useCard(card, next, false);
			}
		},
	},
	jlsg_bijing: {
		audio: "ext:极略/audio/skill:2",
		trigger: { target: "useCardToTargeted" },
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			if (get.name(event.card) != "sha" && get.type(event.card, null, false) != "trick") {
				return false;
			}
			return event.player.countDiscardableCards(player, "he") > 1 && player.countDiscardableCards(player, "he") > 0;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			if (jlsgAi.aiAttitude(player, event.player) >= 0 || get.effect(player, event.card, event.player, player) >= 0) {
				return false;
			}
			return get.effect(player, { name: "guohe_copy2" }, player, player) + (2 * jlsgAi.aiCardsValue(event.player.getCards("he"), player)) / 4 > 0;
		},
		prompt(event, player) {
			return `闭境：是否弃置${get.translation(event.player)}的两张牌，然后弃置自己一张牌`;
		},
		prompt2(event, player) {
			return `若弃置的牌颜色均相同，你令${get.translation(event.card)}对你无效`;
		},
		logTarget: "player",
		async content(event, trigger, player) {
			const result1 = await player
				.discardPlayerCard(true, "he", [2, 2], trigger.player)
				.set("ai", button => {
					if (get.event().check > 0) {
						return false;
					}
					return get.event().choice.includes(button.link);
				})
				.set(
					"check",
					(function () {
						let effect = trigger.player.getUseValue(trigger.card),
							att = get.attitude(player, trigger.player);
						return effect / att;
					})()
				)
				.set(
					"choice",
					(function () {
						let cards = trigger.player.getDiscardableCards(player, "e");
						if (trigger.player.isUnderControl(true) || player.hasSkillTag("viewHandcard", null, trigger.player, true)) {
							cards = trigger.player.getDiscardableCards(player, "he");
						}
						const black = cards.filter(i => get.color(i, null, false) == "black").sort((a, b) => get.value(a) - get.value(b)),
							red = cards.filter(i => get.color(i, null, false) == "red").sort((a, b) => get.value(a) - get.value(b));
						if (black.length == 1 && red.length == 1) {
							return cards;
						} else if (black.length == 1 && red.length) {
							return red.slice(0, 2);
						} else if (red.length == 1 && black.length) {
							return black.slice(0, 2);
						} else {
							if (cards.length == 0 || black.length == 1 || red.length == 1) {
								return cards.concat(trigger.player.getDiscardableCards(player, "h")).unique().slice(0, 2);
							}
							const blacksum = black.reduce((num, card) => num + get.value(card), 0),
								redsum = red.reduce((num, card) => num + get.value(card), 0);
							if (blacksum > redsum) {
								return black.slice(0, 2);
							}
							return red.slice(0, 2);
						}
					})()
				)
				.forResult();
			if (result1.bool) {
				const colors = result1.links.map(i => get.color(i, false));
				const result2 = await player
					.chooseToDiscard(true, 1, "he")
					.set("prompt", `闭境：请弃置一张牌（已弃置${get.translation(colors)}）`)
					.set("ai", card => {
						const colors = get.event().colors;
						const jlsgAi = lib.jlsg.ai,
							score = jlsgAi.aiSelfDiscardScore(card, get.player()) + 1;
						return colors.length == 2 || get.color(card) == colors[0] ? score + 2 : score;
					})
					.set("colors", colors.unique())
					.forResult();
				if (result2.bool) {
					colors.add(get.color(result2.cards[0])).unique();
					if (colors.length == 1) {
						trigger.getParent().excluded.add(player);
						game.log(player, "取消了", trigger.card, "对自己的目标");
					}
				}
			}
		},
	},
	jlsg_gongao: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "dying" },
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			return !player.hasHistory("useSkill", evt => evt.skill == "jlsg_gongao" && evt.targets?.includes(event.player));
		},
		forced: true,
		logTarget: "player",
		async content(event, trigger, player) {
			await player.gainMaxHp(1);
			await player.recover(1);
		},
		ai: {
			threaten: 1.5,
		},
	},
	jlsg_juyi: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "phaseZhunbeiBegin" },
		async cost(event, trigger, player) {
			event.result = await player
				.chooseBool(`###${get.translation(event.skill)}：是否减1点体力上限并获得以下效果？###摸牌数、手牌上限、攻击范围、使用【杀】的次数上限+1`)
				.set("ai", (event, player) => {
					if (player.hp <= 1 || lib.jlsg.ai.aiNeedDefend(player) || player.maxHp <= 2) {
						return false;
					}
					return player.isDamaged() && player.countCards("h") > player.hp;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.loseMaxHp(1);
			player.addMark(event.name, 1, false);
			if (!player.hasSkill(`${event.name}_buff`)) {
				player.addSkill(`${event.name}_buff`);
			}
		},
		subSkill: {
			buff: {
				sub: true,
				sourceSkill: "jlsg_juyi",
				charlotte: true,
				mod: {
					maxHandcard(player, num) {
						return num + player.countMark("jlsg_juyi");
					},
					attackRange(player, num) {
						return num + player.countMark("jlsg_juyi");
					},
					cardUsable(card, player, num) {
						if (get.name(card, player) == "sha") {
							return num + player.countMark("jlsg_juyi");
						}
					},
				},
				marktext: "举",
				intro: {
					content(storage, player) {
						return "摸牌数、手牌上限、攻击范围、使用【杀】的次数上限+" + storage;
					},
				},
				trigger: { player: "phaseDrawBegin1" },
				filter(event, player) {
					return event.num > 0 && !event.numFixed && player.countMark("jlsg_juyi");
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.num += player.countMark("jlsg_juyi");
				},
			},
		},
		ai: {
			effect: {
				target(card, player, target) {
					if (get.tag(card, "recover")) {
						let num = get.tag(card, "recover");
						if (target.isDamaged() && target.maxHp < 5) {
							return;
						}
						if (target.hp <= target.maxHp - num && target.hp > 4) {
							return [1, -1];
						}
					}
				},
			},
		},
	},
	jlsg_weizhong: {
		audio: "ext:极略/audio/skill:2",
		onremove: true,
		trigger: { player: ["gainMaxHpEnd", "loseMaxHpEnd", "dying"] },
		filter(event, player) {
			if (event.name != "dying") {
				return event.num > 0;
			}
			if (player.storage.jlsg_weizhong) {
				return false;
			}
			const first = game.getAllGlobalHistory("everything", evt => evt.name == "dying")[0];
			return first == event && first.player == player;
		},
		forced: true,
		async content(event, trigger, player) {
			if (trigger.name != "dying") {
				await player.draw(2);
			} else {
				player.setStorage("jlsg_weizhong", true, true);
				await player.recoverTo(player.maxHp);
			}
		},
	},
	jlsg_youyan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: "useCardAfter" },
		filter(event, player) {
			if (event.card.storage?.jlsg_youyan) {
				return false;
			}
			if (!player.isPhaseUsing()) {
				return false;
			}
			if (!["basic", "trick"].includes(get.type(event.card))) {
				return false;
			}
			if (lib.card[event.card.name]?.notarget) {
				return false;
			}
			return game.hasPlayer(current => !player.hasStorage("jlsg_youyan_used", current));
		},
		async cost(event, trigger, player) {
			const card = get.autoViewAs({ name: trigger.card.name, storage: { jlsg_youyan: true } }, []);
			const select = get.select(lib.card[trigger.card.name]?.selectTarget);
			let toSelf = false;
			if (select[1] >= 1) {
				toSelf = true;
			}
			event.result = await player
				.chooseTarget(`###是否发动诱言？###选择一名角色令其${toSelf ? "对你" : ""}使用【${get.translation(card.name)}】，然后你恢复1点体力并摸三张牌`)
				.set("filterTarget", (card, player, target) => !player.hasStorage("jlsg_youyan_used", target))
				.set("ai", target => {
					const player = get.player(),
						card = get.event().card,
						toSelf = get.event().toSelf,
						extraEff = get.event().extraEff;
					const jlsgAi = lib.jlsg.ai;
					if (toSelf) {
						return jlsgAi.aiSupportScore(player, player, "recover") + jlsgAi.aiSupportScore(player, player, "draw", 3) + get.effect(player, card, target, player) * 0.5;
					}
					return get.attitude(player, target) < 0 ? target.getUseValue(card) + jlsgAi.aiTargetScore(player, target, "attack") * 0.2 : -3;
				})
				.set("extraEff", get.recoverEffect(player, player, player) + get.effect(player, { name: "draw" }, player, player) * 1.5)
				.set("card", card)
				.set("toSelf", toSelf)
				.forResult();
			if (event.result) {
				event.result.cost_data = { card, toSelf };
			}
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cost_data: { card, toSelf },
			} = event;
			player.addTempSkill("jlsg_youyan_used", { player: "phaseUseEnd" });
			player.markAuto("jlsg_youyan_used", [target]);
			let next;
			if (target == player && toSelf) {
				next = player.useCard(card, player);
			} else {
				next = target.chooseUseTarget(card, true);
				if (toSelf) {
					next.set("source", player).set("filterTarget", (card, player, target) => target == get.event().source);
				}
			}
			await next;
			await player.recover(1);
			await player.draw(3);
		},
		subSkill: {
			used: {
				sourceSkill: "jlsg_youyan",
				sub: true,
				charlotte: true,
				onremove: true,
				intro: {
					content: "本阶段已对$发动过技能",
				},
			},
		},
	},
	jlsg_zhuihuan: {
		audio: "ext:极略/audio/skill:2",
		onremove: true,
		intro: {
			nocount: true,
			content(storage, player) {
				const targets1 = storage[0],
					targets2 = storage[1];
				let str = "";
				if (targets1.length) {
					str += `昨日之仇，如芒在背：${get.translation(targets1)}`;
				}
				if (targets1.length && targets2.length) {
					str += "<br>";
				}
				if (targets2.length) {
					str += `今日之举，不过权计：${get.translation(targets2)}`;
				}
				if (!str.length) {
					return `暂时没有仇家`;
				}
				return str;
			},
		},
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return player.hasStorage("jlsg_zhuihuan");
		},
		direct: true,
		async content(event, trigger, player) {
			const targets = player.getStorage("jlsg_zhuihuan")[0].filter(target => target.isIn());
			if (targets.length) {
				const result = await player
					.chooseBool(get.prompt2(event.name, player.getStorage("jlsg_zhuihuan")[0], player))
					.set("ai", (event, player) => {
						return player.getStorage("jlsg_zhuihuan")[0].every(current => get.attitude(player, current) < 0) && player.getStorage("jlsg_zhuihuan")[0].reduce((sum, current) => sum + lib.jlsg.ai.aiDamageScore(player, current), 0) > 0;
					})
					.forResult();
				if (result.bool) {
					player.logSkill(event.name, targets);
					for (let target of targets) {
						if (!target.isIn()) {
							continue;
						}
						await target.damage(2, player, "nocard");
					}
				}
			}
			player.storage.jlsg_zhuihuan[0] = [];
			player.markSkill("jlsg_zhuihuan");
		},
		group: ["jlsg_zhuihuan_record"],
		subSkill: {
			record: {
				sourceSkill: "jlsg_zhuihuan",
				sub: true,
				forced: true,
				popup: false,
				charlotte: true,
				trigger: { player: ["phaseBegin", "damageEnd"] },
				filter(event, player) {
					if (event.name == "damage") {
						return event.source?.isIn() && event.source != player;
					}
					return true;
				},
				async content(event, trigger, player) {
					if (trigger.name == "damage") {
						if (!player.hasStorage("jlsg_zhuihuan")) {
							return;
						}
						if (player.storage.jlsg_zhuihuan[1]) {
							player.storage.jlsg_zhuihuan[1].add(trigger.source);
							player.storage.jlsg_zhuihuan[1].sortBySeat();
						}
					} else {
						if (!player.storage.jlsg_zhuihuan) {
							player.setStorage("jlsg_zhuihuan", [[], []], true);
						} else {
							player.storage.jlsg_zhuihuan[0] = player.storage.jlsg_zhuihuan[1].slice();
							player.storage.jlsg_zhuihuan[1] = [];
						}
					}
					player.markSkill("jlsg_zhuihuan");
				},
			},
		},
	},
	jlsg_jishe: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			for (const name of lib.inpile) {
				if (get.type(name, null, false) != "trick") {
					continue;
				}
				const card = get.autoViewAs({ name, isCard: true }, []);
				if (!get.tag(card, "natureDamage") && get.tag(card, "damage")) {
					continue;
				}
				// phaseUse 的 chooseToUse 事件通常无 filterCard，缺失时不应恒判为不可用
				if (!event.filterCard || event.filterCard(card, event.player, event)) {
					return true;
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const list = [];
				for (const name of lib.inpile) {
					if (get.type(name, null, false) != "trick") {
						continue;
					}
					const card = get.autoViewAs({ name, isCard: true }, []);
					if (!get.tag(card, "natureDamage") && get.tag(card, "damage")) {
						continue;
					}
					if (!event.filterCard || event.filterCard(card, event.player, event)) {
						list.push(["trick", "", name]);
					}
				}
				return ui.create.dialog("极奢", [list, "vcard"]);
			},
			check(button) {
				const player = get.player(),
					card = get.autoViewAs({ name: button.link[2], isCard: true }, []);
				if (["wugu", "zhulu_card", "yiyi", "lulitongxin", "lianjunshengyan", "diaohulishan"].includes(card.name)) {
					return 0;
				}
				return player.getUseValue(card);
			},
			backup(links, player) {
				const backup = get.copy(get.info("jlsg_jishe_backup"));
				backup.viewAs = get.autoViewAs({ name: links[0][2], isCard: true }, []);
				return backup;
			},
			prompt(links, player) {
				const card = get.autoViewAs({ name: links[0][2] }, []);
				return "极奢：视为使用一张" + get.translation(card);
			},
		},
		subSkill: {
			backup: {
				audio: "jlsg_jishe",
				selectCard: 0,
				filterCard: lib.filter.none,
				popname: true,
				async precontent(event, trigger, player) {
					player.addTempSkill("jlsg_jishe_used", { player: "phaseUseAfter" });
					player.addMark("jlsg_jishe_used", 1, false);
					player
						.when({ player: "useCardAfter" })
						.filter(evt => evt.skill == "jlsg_jishe_backup")
						.then(async (event, trigger, player) => {
							if (player.countMark("jlsg_jishe_used") > player.maxHp) {
								await player.loseMaxHp(1);
							}
						});
				},
			},
			used: {
				sub: true,
				sourceSkill: "jlsg_jishe",
				onremove: true,
				charlotte: true,
				mark: true,
				marktext: "奢",
				intro: {
					markcount: "mark",
					content(storage) {
						return `本阶段已发动${storage}次`;
					},
				},
			},
		},
		ai: {
			fireAttack: true,
			order(item, player) {
				return lib.jlsg.ai.aiNeedDefend(player) ? 0.5 : 2 * player.maxHp - player.countMark("jlsg_jishe_used");
			},
			result: {
				player(player) {
					const event = get.event();
					if (event.jlsg_jishe?.length) {
						const cards = event.jlsg_jishe.map(name => get.autoViewAs({ name }, []));
						return Number(cards.some(card => get.value(card) + player.maxHp * 3 - 16 - player.countMark("jlsg_jishe_used") > 0));
					}
					return 0;
				},
			},
		},
	},
	jlsg_lianhuo: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			target: "useCardToTargeted",
			player: "damageBegin3",
		},
		filter(event, player) {
			if (event.name == "damage") {
				return event.hasNature("fire") && player.isLinked() && event.num > 0;
			}
			return ["basic", "trick"].includes(get.type2(event.card)) && !player.isLinked();
		},
		forced: true,
		logAudio(event, player) {
			if (event.name == "damage") {
				return ["ext:极略/audio/skill/jlsg_lianhuo2.mp3"];
			}
			return ["ext:极略/audio/skill/jlsg_lianhuo1.mp3"];
		},
		async content(event, trigger, player) {
			if (trigger.name == "damage") {
				trigger.num += 2;
			} else {
				await player.link();
			}
		},
		ai: {
			neg: true,
			effect: {
				target(card, player, target) {
					if (target.isLinked()) {
						return;
					}
					if (get.tag(card, "fireDamage")) {
						if (player.hasSkillTag("jueqing", false, target)) {
							return;
						}
						return [1, -3];
					}
				},
			},
		},
	},
	jlsg_lianhua: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseUseBegin" },
		filter(event, player) {
			return event.player.countDiscardableCards(player, "h");
		},
		logTarget: "player",
		prompt(event, player) {
			return get.prompt("jlsg_lianhua", event.player);
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai;
			return (player !== event.player && get.attitude(player, event.player) > 0) || (get.attitude(player, event.player) < 0 && !jlsgAi.aiNeedDefend(player) && event.player.countCards("he") <= 2);
		},
		async content(event, trigger, player) {
			if (trigger.player != player) {
				await player.viewHandcards(trigger.player);
			}
			const result = await player
				.discardPlayerCard(trigger.player, "h", [1, Infinity], "visible")
				.set("ai", button => {
					const card = button.link,
						player = get.player(),
						target = get.event().target;
					if (get.attitude(player, target) > 0) {
						if (target.hasUseTarget(card)) {
							return 8 - get.value(card, target);
						}
						return 6 - get.value(card, target);
					}
					return target.getUseValue(card);
				})
				.forResult();
			if (!result?.bool || !result?.links?.length) {
				return;
			}
			let num = result.links.length + 1;
			const cards = [];
			while (num > 0) {
				const card = lib.jlsg.createTempCard(null, null, null, null, true);
				if (card) {
					cards.add(card);
				}
				num--;
			}
			if (cards.length) {
				await trigger.player.gain(cards, "draw");
			}
		},
	},
	jlsg_zhafu: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["loseAfter", "loseAsyncAfter", "cardsDiscardAfter", "replaceEquipAfter"],
		},
		filter(event, player) {
			let cards;
			if (event.name == "replaceEquip") {
				cards = event.result?.cards || [];
			} else {
				cards = event.getd();
			}
			return cards.some(i => i.classList.contains("jlsg_tempCard-glow") || i.hasGaintag("eternal_zuoyou_manjuan"));
		},
		check(event, player) {
			return player.hp > 1 && !lib.jlsg.ai.aiNeedDefend(player) && get.effect(player, { name: "draw" }, player, player) > 0;
		},
		frequent: true,
		async content(event, trigger, player) {
			await player.draw(1);
		},
	},
	jlsg_ciwei: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "useCardToTargeted",
		},
		filter(event, player) {
			if ((player.hasStorage("jlsg_ciwei_used", "change") && player.hasStorage("jlsg_ciwei_used", "unchange")) || !["basic", "trick"].includes(get.type(event.card)) || event.parent.targets.length > event.parent.triggeredTargets4.length) {
				return false;
			}
			let change = false;
			const history = (player.storage.jlsg_ciwei_record || []).filter(evt => evt.card == event.card);
			let targetsList;
			for (let evt of history) {
				const { targets = [], excluded = [] } = evt;
				const targetsx = targets.slice().removeArray(excluded);
				if (!targetsList) {
					targetsList = targetsx;
					continue;
				}
				if (!targetsList.every(target => targetsx.includes(target)) || !targetsx.every(target => targetsList.includes(target))) {
					change = true;
					break;
				} else {
					targetsList = targetsx;
				}
			}
			if (change && event.player != player && !player.hasStorage("jlsg_ciwei_used", "change")) {
				return "change";
			} else if (!change && !player.hasStorage("jlsg_ciwei_used", "unchange")) {
				return "unchange";
			}
			return false;
		},
		async cost(event, trigger, player) {
			const key = get.info(event.skill).filter(trigger, player),
				{ targets = [], excluded = [] } = trigger.parent;
			const targetsx = targets.slice().removeArray(excluded);
			let str = `###${get.prompt("jlsg_ciwei", trigger.player)}###`,
				choice = (function () {
					return (
						targetsx.reduce((eff, target) => {
							return eff + get.effect(target, trigger.card, trigger.player, player);
						}, 0) / targetsx.length
					);
				})();
			if (key == "change") {
				str += `令${get.translation(trigger.card)}无效并令${get.translation(trigger.player)}失去1点体力`;
				let losehp = get.effect(trigger.player, { name: "losehp" }, player, player);
				choice = -choice + losehp > 0;
			} else {
				str += `令${get.translation(trigger.card)}无法被响应，然后令${get.translation(trigger.player)}获得此牌并恢复1点体力`;
				let eff = trigger.player.isDamaged() ? get.recoverEffect(trigger.player, player, player) : -2;
				choice = choice + eff > 0;
			}
			const result = await player.chooseBool(str).set("choice", choice).forResult();
			event.result = result;
			if (result?.bool) {
				event.result.cost_data = { key };
				event.result.targets = [trigger.player];
			}
		},
		async content(event, trigger, player) {
			const key = event.cost_data.key;
			player.addTempSkill("jlsg_ciwei_used");
			player.storage.jlsg_ciwei_used.add(key);
			player.markSkill("jlsg_ciwei_used");
			if (key == "change") {
				game.log(player, "令", trigger.card, "无效");
				trigger.parent.targets = [];
				trigger.parent.all_excluded = true;
				await trigger.player.loseHp(1);
			} else {
				game.log(player, "令", trigger.card, "无法响应");
				trigger.parent.directHit = game.players;
				const cards = (trigger.card?.cards || []).filterInD("od");
				if (cards.length) {
					await trigger.player.gain(cards, "gain2");
				}
				await trigger.player.recover(1);
			}
		},
		group: ["jlsg_ciwei_record"],
		subSkill: {
			record: {
				audio: false,
				init(player, skill) {
					player.setStorage(skill, [], true);
				},
				onremove: true,
				trigger: {
					global: ["useCardBefore", "useCardBegin", "useCard0", "useCard1", "yingbian", "useCard2", "useCard", "useCardToPlayer", "useCardToTarget", "useCardToPlayered", "useCardToTargeted", "useCardAfter"],
				},
				charlotte: true,
				firstDo: true,
				forced: true,
				popup: false,
				filter(event, player, name) {
					if ((player.hasStorage("jlsg_ciwei_used", "change") && player.hasStorage("jlsg_ciwei_used", "unchange")) || !["basic", "trick"].includes(get.type(event.card))) {
						return false;
					}
					if (name == "useCardAfter") {
						if (player.storage.jlsg_ciwei_record?.some(evt => evt.card == event.card)) {
							return true;
						}
					}
					return true;
				},
				async content(event, trigger, player) {
					if (event.triggername != "useCardAfter") {
						const evt = event.triggername.startsWith("useCardTo") ? trigger.parent : trigger;
						const { targets = [], excluded = [] } = evt;
						player.storage[event.name].push({
							name: event.triggername,
							card: trigger.card,
							targets: targets.slice(),
							excluded: excluded.slice(),
						});
					} else {
						player.setStorage(
							event.name,
							player.storage[event.name].filter(evt => evt.card != trigger.card)
						);
					}
					player.markSkill(event.name);
				},
			},
			used: {
				init(player, skill) {
					player.setStorage(skill, [], true);
				},
				onremove: true,
				mark: true,
				intro: {
					content(storage) {
						let str = "本回合已因";
						let list = [];
						if (storage.includes("change")) {
							list.add("变化");
						}
						if (storage.includes("unchange")) {
							list.add("不变");
						}
						return `本回合已触发：${list.join("、")}`;
					},
				},
			},
		},
		ai: {
			expose: 0.2,
		},
	},
	jlsg_caiyuan: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			target: "useCardToTarget",
		},
		filter(event, player) {
			if (!["basic", "trick"].includes(get.type(event.card)) || get.color(event.card, event.player) == "black") {
				return false;
			}
			return event.getParent().targets.length == 1;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt("jlsg_caiyuan"))
				.set("prompt2", `摸两张牌，然后将${get.translation(trigger.card)}的目标转移给一名其他角色`)
				.set("filterTarget", (_, player, target) => target != player)
				.set("otherEff", get.effect(player, { name: "draw" }, player, player) - get.effect(player, trigger.card, trigger.player, player))
				.set("ai", target => {
					const trigger = get.event().getParent().getTrigger(),
						player = get.player(),
						otherEff = get.event().otherEff,
						eff = get.effect(target, trigger.card, trigger.player, player);
					return eff + otherEff + lib.jlsg.ai.aiTargetScore(player, target, "attack") * 0.2;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const { targets } = event;
			await player.draw(2);
			trigger.getParent().targets = targets;
		},
		ai: {
			expose: 0.2,
			effect: {
				target(card, player, target) {
					if (!["basic", "trick"].includes(get.type(card)) || get.color(card, player) == "black") {
						return;
					}
					return [0.5, 2, 0.5, 0];
				},
			},
		},
	},
	jlsg_luanzhan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "useCardAfter" },
		usable: 1,
		filter(event, player) {
			if (event.card.name !== "sha" && get.type(event.card) != "trick") {
				return false;
			}
			const card = get.autoViewAs({ ...event.card, cards: [], isCard: true }, []),
				targets = [player, event.player].unique().filter(p => p.isIn());
			return targets.some(current => lib.jlsg.canUse(player, card, current, false));
		},
		async cost(event, trigger, player) {
			let { card } = trigger,
				targets = [player, trigger.player]
					.unique()
					.filter(p => p.isIn())
					.sortBySeat(_status.currentPhase);
			card = get.autoViewAs({ ...card, cards: [], isCard: true }, []);
			event.result = await player
				.chooseBool()
				.set("prompt", get.prompt("jlsg_luanzhan"))
				.set("prompt2", `对${get.translation(targets)}使用一张${get.translation(card)}然后摸两张牌`)
				.set("ai", (event, player) => {
					const { targets, card } = get.event();
					const jlsgAi = lib.jlsg.ai,
						useEff = targets.reduce((sum, current) => sum + get.effect(current, card, player, player), 0),
						drawEff = jlsgAi.aiSupportScore(player, player, "draw", 2);
					return useEff + drawEff > (jlsgAi.aiNeedDefend(player) ? 3 : 0);
				})
				.set("card", card)
				.set(
					"targets",
					targets.filter(current => {
						if (!current.isIn()) {
							return false;
						}
						if (card.name != "sha") {
							return player.canUse(card, current, false);
						}
						return lib.jlsg.canUse(player, card, current, false);
					})
				)
				.forResult();
			if (event.result?.bool) {
				event.result.cost_data = { targets, card };
			}
		},
		async content(event, trigger, player) {
			let {
				cost_data: { targets, card },
			} = event;
			targets = targets.filter(current => {
				if (!current.isIn()) {
					return false;
				}
				if (card.name != "sha") {
					return player.canUse(card, current, false);
				}
				return lib.jlsg.canUse(player, card, current, false);
			});
			if (targets.length) {
				await player.useCard(card, targets);
			}
			await player.draw(2);
		},
	},
	jlsg_yuqi: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["phaseZhunbeiBegin", "phaseJieshuBegin", "damageEnd"],
		},
		filter(event, player) {
			if (event.name == "damage") {
				return game.countPlayer();
			}
			return game.hasPlayer(current => current.hasSex("male"));
		},
		async cost(event, trigger, player) {
			let str = "令",
				sexFilter = trigger.name != "damage";
			if (trigger.name == "damage") {
				str += "一名角色";
			} else {
				str += "你和一名其他男性角色各";
			}
			str += "失去一点体力";
			event.result = await player
				.chooseTarget(get.prompt("jlsg_yuqi"))
				.set("prompt2", str)
				.set("filterTarget", (_, player, target) => {
					if (get.event().sexFilter) {
						return player != target && target.hasSex("male");
					}
					return true;
				})
				.set("ai", target => {
					const player = get.player();
					const jlsgAi = lib.jlsg.ai,
						targetEff = jlsgAi.aiDamageScore(player, target);
					if (!get.event().sexFilter) {
						return targetEff;
					}
					return targetEff + get.event().playerEff;
				})
				.set("sexFilter", sexFilter)
				.set("playerEff", get.effect(player, { name: "losehp" }, player, player))
				.forResult();
			if (sexFilter && event.result?.bool) {
				event.result.targets.add(player);
				event.result.targets.sortBySeat();
			}
		},
		async content(event, trigger, player) {
			for (let target of event.targets) {
				await target.loseHp(1);
			}
		},
	},
	jlsg_shanshen: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "loseHpEnd" },
		check(event, player) {
			return lib.jlsg.ai.aiNeedDefend(player) || player.getDamagedHp() > 0;
		},
		async content(event, trigger, player) {
			const list = lib.jlsg.typePBTY.basic.randomGets(2),
				cards = [];
			for (let info of list) {
				const [suit, number, name, nature = null] = info;
				let card = lib.jlsg.createTempCard(name, suit, nature, number);
				if (card) {
					cards.push(card);
				}
			}
			if (cards.length) {
				player.addSkill("jlsg_shanshen_mark");
				const next = player.gain(cards, "draw", "log");
				next.gaintag.add("jlsg_shanshen");
				await next;
			}
		},
		subSkill: {
			mark: {
				sourceSkill: "jlsg_shanshen",
				sub: true,
				charlotte: true,
				mod: {
					ignoredHandcard(card, player) {
						if (card.hasGaintag("jlsg_shanshen")) {
							return true;
						}
					},
					cardDiscardable(card, player, name) {
						if (name == "phaseDiscard" && card.hasGaintag("jlsg_shanshen")) {
							return false;
						}
					},
				},
				onremove(player) {
					player.removeGaintag("jlsg_shanshen");
				},
			},
		},
		ai: {
			maihp: true,
			effect: {
				player(card, player, target) {
					if (player == target) {
						return;
					}
					if (get.tag(card, "damage")) {
						if (player.hasSkillTag("jueqing", false, target)) {
							return [1, 2];
						}
					} else if (get.tag(card, "loseHp")) {
						return [1, 2];
					}
				},
				target(card, player, target) {
					if (target.hp <= 1) {
						return;
					}
					if (get.tag(card, "damage")) {
						if (player.hasSkillTag("jueqing", false, target)) {
							return [1, 2];
						}
					}
					if (get.tag(card, "loseHp")) {
						return [1, 2];
					}
				},
			},
		},
	},
	jlsg_zhengu: {
		audio: "ext:极略/audio/skill:2",
		trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
		async cost(event, trigger, player) {
			let num = player.isDamaged() ? 2 : 1;
			let min = Math.max(0, player.countCards("h") - num),
				max = player.countCards("h") + num;
			event.result = await player
				.chooseTarget(`###${get.prompt(event.skill)}###你可以令一名角色将手牌数调整至${min}或${max}`)
				.set("ai", target => {
					const player = get.player(),
						min = get.event().numberList[0],
						max = get.event().numberList[1];
					const jlsgAi = lib.jlsg.ai,
						hs = target.countDiscardableCards(target, "h"),
						att = jlsgAi.aiAttitude(player, target);
					return Math.max(att * Math.max(0, min - hs), att * (max - hs)) + jlsgAi.aiTargetScore(player, target, "disrupt") * 0.2;
				})
				.set("numberList", [min, max])
				.forResult();
			if (event.result?.bool) {
				event.result.cost_data = [min, max];
			}
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cost_data: [min, max],
			} = event;
			const hs = target.countDiscardableCards(target, "h"),
				choiceList = [`由${hs}调整为${min}`, `由${hs}调整为${max}`];
			const result = await player
				.chooseControlList(choiceList)
				.set("prompt", `###镇骨###将${get.translation(target)}手牌数`)
				.set("ai", (event, player) => {
					const {
						targets: [target],
						cost_data: [min, max],
					} = event;
					let att = get.attitude(player, target);
					let num1 = att * Math.max(0, min - hs),
						num2 = att * (max - hs);
					return num1 > num2 ? 0 : 1;
				})
				.forResult();
			if (result && result.control != "cancel2") {
				let num = [min, max][result.index];
				if (hs == num) {
					return;
				}
				if (hs > num) {
					await target.chooseToDiscard(true, hs - num, "h");
				} else {
					await target.drawTo(num);
				}
			}
		},
	},
	jlsg_tianjiang: {
		audio: "ext:极略/audio/skill:2",

		enable: "phaseUse",
		position: "he",
		filter(event, player) {
			return player.countCards("he", card => get.type(card) == "equip");
		},
		filterCard: card => get.type(card) == "equip",
		check() {
			return 1;
		},
		filterTarget(event, player, target) {
			const card = ui.selected.cards[0];
			return !!card && target != player && target.canEquip(card, true);
		},
		prepare: "give",
		discard: false,
		lose: false,
		async content(event, trigger, player) {
			await event.target.equip(event.cards[0]);
			if (player.isIn()) {
				await player.draw(2);
			}
		},
		ai: {
			expose: 0.2,
			order(item, player) {
				if (player.countCards("he", card => get.subtype(card) === "equip1" && get.value(card, player) > 4)) {
					return 11;
				}
				return 1;
			},
			result: {
				target(player, target) {
					if (ui.selected.cards.length) {
						let card = ui.selected.cards[0],
							tv = get.value(card, target),
							sub = get.subtype(card);
						if (sub === "equip1") {
							let ev = Infinity,
								te = target.getEquips(1);
							if (!te.length) {
								return tv;
							}
							te.forEach(i => {
								ev = Math.min(ev, get.value(i));
							});
							return 2 + tv - ev;
						}
						if (target.hasCard(i => get.subtype(i) === sub, "he")) {
							return 0;
						}
						let pv = get.value(card, player);
						if (pv > 0 && Math.abs(tv) <= pv) {
							return 0;
						}
						return tv;
					}
					return 0;
				},
			},
		},
		group: "jlsg_tianjiang_start",
		subSkill: {
			start: {
				audio: "jlsg_tianjiang",
				trigger: {
					global: "phaseBefore",
					player: ["enterGame", "phaseBegin"],
				},
				filter(event, player, name) {
					if (name == "phaseBegin") {
						return true;
					}
					return event.name != "phase" || game.phaseNumber == 0;
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					const list = lib.jlsg.typePBTY.equip
							.filter(([suit, number, name]) => {
								const subtype = get.subtype(name);
								if (player.countEmptySlot(subtype) > 0) {
									return player.canEquip(name);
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
							if (player.canEquip(card)) {
								await player.chooseUseTarget(card, true, "nopopup");
							}
						}
					}
				},
			},
		},
	},
	jlsg_zhuren: {
		intro: {
			markcount: "mark",
			content: "mark",
		},
		//附魔显示
		initCardPrompt(bool) {
			if (!_status.postReconnect.jlsg_zhuren_cardPrompt) {
				_status.postReconnect.jlsg_zhuren_cardPrompt = [
					function (bool) {
						lib.skill.jlsg_zhuren.initCardPrompt(bool);
					},
					[true],
				];
			}
			for (let i in lib.card) {
				const info = lib.card[i];
				if (info?.subtype != "equip1") {
					continue;
				} else if (info.jlsg_zhuren_cardPrompt) {
					continue;
				}
				if (info.cardPrompt) {
					const { cardPrompt } = info;
					info.jlsg_zhuren_cardPrompt = cardPrompt;
				}
				info.cardPrompt = function (card, player) {
					let str = "",
						cardInfo;
					if (!card?.name) {
						cardInfo = this;
					} else {
						cardInfo = get.info(card, false);
					}
					if (cardInfo.jlsg_zhuren_cardPrompt) {
						str += cardInfo.jlsg_zhuren_cardPrompt(card, player);
					} else {
						const name = card?.name ?? cardInfo?.name;
						if (name && lib.translate[name + "_info"]) {
							str += lib.translate[name + "_info"];
						}
					}
					if (card) {
						let vcard = card;
						const cardSymbol = card[card?.cardSymbol];
						if (cardSymbol) {
							vcard = cardSymbol;
						}
						if (Object.keys(vcard.storage?.jlsg_zhuren || {}).length) {
							const str2 = [`<br><span style="color: #8b2caeff" data-nature="graymm">附魔效果</span>：`];
							const storage = vcard.storage.jlsg_zhuren;
							for (const type in storage) {
								const typeList = storage[type];
								for (const subtype in typeList) {
									const skillName = `jlsg_zhuren_${type}_${subtype}`,
										num = vcard.storage.jlsg_zhuren?.[type]?.[subtype];
									if (!(skillName in lib.skill) || !vcard.skills?.includes(skillName) || !num) {
										continue;
									}
									str2.push(get.info(skillName).description.replaceAll(/\d+/g, num));
								}
							}
							str += str2.join("<br><li>");
						}
					}
					return str;
				};
			}
		},
		//创建附魔技能
		createSkill(info) {
			if (!_status.postReconnect.jlsg_zhuren) {
				_status.postReconnect.jlsg_zhuren = [
					function (list) {
						for (const info of list) {
							lib.skill.jlsg_zhuren.createSkill(info);
						}
					},
					[],
				];
			}
			if (!_status.postReconnect.jlsg_zhuren[1].some(infox => infox.description === info.description)) {
				_status.postReconnect.jlsg_zhuren[1].push(info);
			}
			const { description, type, subtype, filter: extraFilter, content: extraContent, getIndex, ...other } = info;
			const skillName = `jlsg_zhuren_${type}_${subtype}`;
			if (!(skillName in lib.skill)) {
				const skill = {
					priority: -Number(subtype) / 1000,
					sub: true,
					sourceSkill: "jlsg_zhuren",
					equipSkill: true,
					charlotte: true,
					description,
					jlsg_zhuren_type: type,
					jlsg_zhuren_subtype: subtype,
					...other,
					extraFilter,
					extraContent,
					filter(...args) {
						const card = args[3];
						if (!card.storage?.jlsg_zhuren?.[type]?.[subtype]) {
							return false;
						}
						return extraFilter ? extraFilter(...args) : true;
					},
					silent: true,
					async content(event, trigger, player) {
						const { log, extraContent } = get.info(event.name);
						if (log !== false) {
							game.log(event.indexedData, "的附魔效果触发了");
						}
						if (extraContent) {
							await extraContent(event, trigger, player);
						}
					},
				};
				if (getIndex) {
					if (getIndex === true) {
						skill.getIndex = function (event, player) {
							return get.info("jlsg_zhuren").getInfo(player, true);
						};
					} else {
						skill.getIndex = getIndex;
					}
				}
				lib.skill[skillName] = skill;
				lib.translate[skillName] = "铸刃附魔";
				lib.translate[skillName + "_info"] = description;
				game.finishSkill(skillName);
			}
			return skillName;
		},
		//录像
		video(player, [info]) {
			if (typeof info === "boolean") {
				lib.skill.jlsg_zhuren.initCardPrompt(info);
			} else {
				lib.skill.jlsg_zhuren.createSkill(info);
			}
		},
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filter(event, player) {
			return player.hasMark("jlsg_zhuren") && game.hasPlayer(target => target.countVCards("e", card => get.subtype(card, false) == "equip1") > 0);
		},
		filterTarget(card, player, target) {
			return target.countVCards("e", card => get.subtype(card, false) == "equip1");
		},
		async precontent(event, trigger, player) {
			const [target] = event.result.targets;
			const es1 = target.getVCards("e", card => get.subtype(card, false) == "equip1"),
				phaseUse = event.getParent("phaseUse"),
				{ checkEffect } = get.info("jlsg_zhuren");
			phaseUse["jlsg_zhuren"] ??= {};
			let vcard = es1[0];
			if (es1.length > 1) {
				vcard = null;
				while (!vcard) {
					const result = await player
						.chooseButton({
							forced: true,
							createDialog: [`###铸刃###请选择${get.translation(target)}的一张武器牌进行附魔`, [es1, "vcard"]],
							ai({ link: vcard }) {
								return get.value(vcard) * Math.abs(lib.jlsg.ai.aiAttitude(get.player(), target));
							},
						})
						.set("target", target)
						.forResult();
					vcard = result?.links?.[0];
				}
			}
			event.result.cards = vcard.cards || [];
			phaseUse["jlsg_zhuren"].vcard = vcard;
			let num = phaseUse["jlsg_zhuren"].num || 0;
			if (!phaseUse["jlsg_zhuren"].record) {
				phaseUse["jlsg_zhuren"].record = {};
				for (let type of ["duanyu", "fuling", "shizhu"]) {
					phaseUse["jlsg_zhuren"].record[type] ??= {};
					const result = checkEffect(vcard, type);
					const list1 = Object.keys(result);
					for (let cnt = 0; cnt < 3 && list1.length; cnt++) {
						num++;
						const numx = list1[Math.floor(event.getRand(num) * list1.length)];
						list1.remove(numx);
						phaseUse["jlsg_zhuren"].record[type][numx] = result[numx];
					}
				}
			}
			phaseUse["jlsg_zhuren"].num = num;
			const map = {
				duanyu: "断玉",
				fuling: "附灵",
				shizhu: "噬主",
			};
			let choice, result;
			while (true) {
				choice = null;
				result = await player
					.chooseButton({
						createDialog: ["铸刃：请选择强化分支", [Object.entries(map), "textbutton"]],
						processAI() {
							const player = get.player(),
								[target] = get.event().getParent().result.targets;
							let link;
							if (get.attitude(player, target) < 0) {
								link = "shizhu";
							} else {
								if (target.hp < 3) {
									link = "fuling";
								} else {
									link = "duanyu";
								}
							}
							return { bool: Boolean(link), links: [link].filter(i => i) };
						},
					})
					.forResult();
				if (!result?.bool || !result.links?.length) {
					break;
				}
				choice = result.links[0];
				const info = phaseUse["jlsg_zhuren"].record[choice];
				result = await player
					.chooseButton({
						createDialog: [`铸刃：请选择强化效果(${map[choice]})`, [Object.entries(info).map(([subtype, info]) => [subtype, info.description]), "textbutton"]],
						ai({ link }) {
							const event = get.event();
							const player = event.player,
								info = event.info,
								[target] = event.getParent().result.targets;
							return info[link].ai_check(target, player);
						},
					})
					.set("info", info)
					.forResult();
				if (result?.bool && result.links?.length) {
					let type = choice;
					choice = { ...info[result.links[0]] };
					choice.type = type;
					choice.subtype = result.links[0];
					break;
				}
			}
			if (!choice) {
				delete phaseUse["jlsg_zhuren"].record;
				delete phaseUse["jlsg_zhuren"].vcard;
				delete phaseUse["jlsg_zhuren"].num;
				delete event.getParent().result;
				event.getParent().goto(0);
			} else {
				phaseUse["jlsg_zhuren"].choice = choice;
				delete phaseUse["jlsg_zhuren"].record;
			}
		},
		lose: false,
		discard: false,
		async content(event, trigger, player) {
			player.removeMark(event.name);
			const {
					jlsg_zhuren: { vcard: vcard, choice: info },
				} = event.getParent("phaseUse"),
				map = {
					duanyu: "断玉",
					fuling: "附灵",
					shizhu: "噬主",
				};
			const { description, type, subtype } = info;
			game.log(player, "对", vcard, "选择", `#y${map[type]}`, "效果为：", `#r${description}`);
			const { createSkill, syncRecord, initCardPrompt } = get.info(event.name);
			const skillName = createSkill(info);
			game.addVideo("skill", player, [event.name, [info]]);
			game.broadcast(createSkill, info);
			syncRecord(vcard, skillName, type, subtype);
			event.targets[0].addEquipTrigger(vcard);
			await game.delay();
			if (!_status.jlsg_zhuren_cardPrompt) {
				game.addVideo("skill", player, [event.name, [true]]);
				game.broadcastAll(function (func) {
					_status.jlsg_zhuren_cardPrompt = true;
					func();
				}, initCardPrompt);
			}
		},
		//获取可用附魔
		checkEffect(card, type, ignore = false) {
			const result = get.copy(get.info("jlsg_zhuren").effectsList[type]),
				record = card.storage?.["jlsg_zhuren"]?.[type] || {};
			for (const subtype in result) {
				const { description } = result[subtype];
				if (description.match(/\d+/g)) {
					continue;
				} else if (description.includes("强化")) {
					if (record?.[subtype] || (typeof ignore === "string" && description.indexOf(ignore) > -1)) {
						delete result[subtype];
					}
					continue;
				} else if (!record?.[subtype]) {
					continue;
				}
				delete result[subtype];
			}
			return result;
		},
		//将附魔灌注到卡牌上
		syncRecord(vcard, ...info) {
			game.broadcastAll(
				function (vcard, skillName, type, subtype) {
					const addSkill = function (card) {
						card.skills ??= get.skillsFromEquips([card]);
						card.skills.add(skillName);
						card.storage ??= {};
						card.storage.jlsg_zhuren ??= {};
						card.storage.jlsg_zhuren[type] ??= {};
						card.storage.jlsg_zhuren[type][subtype] ??= 0;
						card.storage.jlsg_zhuren[type][subtype]++;
					};
					addSkill(vcard);
					if (get.itemtype(vcard) == "vcard" && get.is.ordinaryCard(vcard)) {
						addSkill(vcard.cards[0]);
					}
				},
				vcard,
				...info
			);
		},
		//获取附魔卡牌/信息
		getInfo(player, getCards) {
			let es = player.getVCards("e"),
				//判定区仍然生效的装备牌
				equipEnabled = player
					.getVCards("j", vcard => {
						if (get.type(vcard) != "equip" || !vcard.storage?.equipEnable) {
							return false;
						}
						return vcard.cards.some(card => get.type(card) == "equip");
					})
					.flatMap(vcard => vcard.cards.filter(card => get.type(card) == "equip")),
				//额外生效卡牌（锦龙）
				extraCards = [player.getExpansions("jlsg_jinlong")].flat().unique();
			const cards = es.concat(equipEnabled).concat(extraCards);
			if (getCards) {
				return cards.filter(vcard => vcard.storage?.jlsg_zhuren);
			}
			return cards.reduce((list, card) => {
				const storage = card.storage?.jlsg_zhuren || {};
				for (let type in storage) {
					list[type] ??= {};
					for (let subtype in storage[type]) {
						list[type][subtype] ??= 0;
						list[type][subtype] += storage[type][subtype];
					}
				}
				return list;
			}, {});
		},
		//附魔效果列表
		effectsList: {
			//断玉
			duanyu: {
				1: {
					description: "锁定技，你使用【杀】造成伤害+1",
					trigger: { player: "useCard" },
					getIndex: true,
					filter(event) {
						return event.card.name == "sha";
					},
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const storage = event.indexedData.storage?.jlsg_zhuren?.[jlsg_zhuren_type]?.[jlsg_zhuren_subtype];
						game.log(trigger.card, "的基础伤害+", storage);
						trigger.baseDamage += storage;
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				2: {
					description: "锁定技，你使用的【杀】的目标上限+1",
					mod: {
						selectTarget(card, player, range) {
							range = get.select(range);
							if (card.name == "sha" && range[1] > 0) {
								const storage = get.info("jlsg_zhuren").getInfo(player);
								range[1] += storage["duanyu"]?.["2"] ?? 0;
							}
						},
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				3: {
					description: "锁定技，当你使用【杀】时，你摸1张牌",
					trigger: { player: "useCard" },
					getIndex: true,
					filter(event) {
						return event.card.name == "sha";
					},
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const storage = event.indexedData.storage?.jlsg_zhuren?.[jlsg_zhuren_type]?.[jlsg_zhuren_subtype];
						await player.draw(storage);
					},
					ai: {
						effect: {
							player_use(card, player) {
								if (card.name != "sha") {
									return;
								}
								const storage = get.info("jlsg_zhuren").getInfo(player);
								return [1, storage["duanyu"]?.["3"] || 0];
							},
						},
					},
					ai_check(player, viewer) {
						return player.hasUseTarget("sha") ? get.effect(player, { name: "draw" }, player, viewer) / 10 : 0;
					},
				},
				4: {
					description: "锁定技，攻击范围+1，使用【杀】的次数上限+1",
					mod: {
						attackRange(player, num) {
							const storage = get.info("jlsg_zhuren").getInfo(player);
							return num + (storage["duanyu"]?.["4"] ?? 0);
						},
						cardUsable(card, player, num) {
							if (card.name == "sha") {
								const storage = get.info("jlsg_zhuren").getInfo(player);
								return num + (storage["duanyu"]?.["4"] ?? 0);
							}
						},
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				5: {
					description: "锁定技，你使用的【杀】不能被【闪】响应",
					trigger: { player: "useCard" },
					getIndex: true,
					filter(event, player) {
						if (!game.players.some(current => !event.directHit.includes(current))) {
							return false;
						}
						return event.card.name == "sha";
					},
					async content(event, trigger, player) {
						game.log(trigger.card, "不能被响应");
						trigger.directHit.addArray(game.players);
					},
					ai: {
						directHit_ai: true,
						skillTagFilter(player, tag, arg) {
							if (arg?.card?.name != "sha") {
								return false;
							}
							const storage = get.info("jlsg_zhuren").getInfo(player);
							return storage["duanyu"]?.["5"] > 0;
						},
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				6: {
					description: "锁定技，你使用的【杀】无视防具",
					ai: {
						unequip: true,
						unequip_ai: true,
						skillTagFilter(player, tag, arg) {
							if (arg?.card?.name != "sha") {
								return false;
							}
							const storage = get.info("jlsg_zhuren").getInfo(player);
							return (storage["duanyu"]?.["6"] ?? 0) > 0;
						},
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
			},
			//附灵
			fuling: {
				1: {
					description: "锁定技，结束阶段，你视为使用1张【杀】",
					trigger: { player: "phaseJieshuBegin" },
					getIndex: true,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						let num = event.indexedData.storage.jlsg_zhuren[jlsg_zhuren_type][jlsg_zhuren_subtype];
						game.log(player, "视为使用", num, "张【杀】");
						while (num-- > 0 && player.isIn()) {
							if (player.hasUseTarget("sha", true, false)) {
								await player.chooseUseTarget("sha", true, false);
							}
						}
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				2: {
					description: "锁定技，出牌阶段开始时，你获得1张随机属性的临时【杀】",
					trigger: { player: "phaseUseBegin" },
					getIndex: true,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						let num = event.indexedData.storage.jlsg_zhuren[jlsg_zhuren_type]?.[jlsg_zhuren_subtype],
							cards = [];
						const { createTempCard } = lib.jlsg;
						while (num-- > 0) {
							let card = createTempCard("sha", null, lib.card.sha.nature.randomGet());
							if (card) {
								cards.add(card);
							}
						}
						if (cards.length) {
							game.log(player, "获得", cards.length, "张随机属性的临时【杀】");
							await player.gain(cards, "draw2");
						}
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				3: {
					description: "锁定技，当装备或从装备区失去此牌后，你加1点体力上限并回复1点体力",
					trigger: { player: ["equipAfter", "loseBegin"] },
					getIndex(event, player) {
						if (event.name == "equip") {
							return [event.card];
						}
						const es = player.getCards("e"),
							cards = event.cards.slice();
						let result = [];
						for (const card of cards) {
							if (!es.includes(card)) {
								continue;
							} else if (card.parentNode) {
								if (card.parentNode.classList.contains("equips")) {
									const VEquip = card[card.cardSymbol];
									if (VEquip) {
										result.add(VEquip);
									}
								}
							}
						}
						return result;
					},
					log: false,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const vcard = event.indexedData;
						if (trigger.name == "equip") {
							game.log(event.indexedData, "的附魔效果触发了");
							const num = vcard.storage.jlsg_zhuren[jlsg_zhuren_type][jlsg_zhuren_subtype];
							await player.gainMaxHp(num);
							await player.recover(num);
						} else {
							if (vcard.cards?.length) {
								player
									.when({
										player: "loseAfter",
										global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
									})
									.filter((evt, player) => {
										const getl = evt.getl?.(player);
										if (!getl?.es) {
											return false;
										}
										for (const card of getl.es) {
											const Vcard = getl.vcard_map.get(card);
											if (Vcard?.name && Vcard.vcardID === vcard.vcardID) {
												return (Vcard.storage?.jlsg_zhuren?.[jlsg_zhuren_type]?.[jlsg_zhuren_subtype] || 0) > 0;
											}
										}
										return false;
									})
									.then(async (_, trigger, player) => {
										game.log(event.indexedData, "的附魔效果触发了");
										const getl = trigger.getl?.(player);
										if (!getl?.es) {
											return;
										}
										let num = 0;
										for (const card of getl.es) {
											const Vcard = getl.vcard_map.get(card);
											if (Vcard?.name && Vcard.vcardID == vcard.vcardID) {
												num += Vcard.storage?.jlsg_zhuren?.[jlsg_zhuren_type]?.[jlsg_zhuren_subtype] || 0;
											}
										}
										if (num > 0 && player.isIn()) {
											await player.gainMaxHp(num);
											await player.recover(num);
										}
									});
							}
						}
					},
					ai_check(player, viewer) {
						return get.recoverEffect(player, player, viewer);
					},
				},
				4: {
					description: "锁定技，当你受到其他角色造成的伤害后，你视为对其使用1张【杀】",
					trigger: { player: "damageEnd" },
					getIndex: true,
					filter(event, player, triggername, card) {
						return event.source?.isIn() && event.source != player;
					},
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						let num = event.indexedData.storage.jlsg_zhuren[jlsg_zhuren_type]?.[jlsg_zhuren_subtype];
						game.log(player, "视为对", trigger.source, "使用", num, "张【杀】");
						while (num-- > 0) {
							if (trigger.source.isIn() && player.canUse("sha", trigger.source, false, false)) {
								await player.useCard({ name: "sha", isCard: true }, trigger.source, false);
							}
						}
					},
					ai: {
						maixie_defend: true,
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				5: {
					description: "锁定技，准备阶段或结束阶段，随机获得一项“断玉”强化",
					trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
					getIndex: true,
					async content(event, trigger, player) {
						const { checkEffect, createSkill, syncRecord } = get.info("jlsg_zhuren");
						// 此效果描述为“随机获得一项断玉强化”，必须硬编码从断玉（duanyu）分支抽取：
						// 因为本技能自身的 jlsg_zhuren_type 是 fuling，不能沿用自身类型。
						const type = "duanyu";
						const result = checkEffect(event.indexedData, type);
						const list = Object.keys(result);
						if (list.length) {
							const num = list[Math.floor(event.getRand() * list.length)];
							const info = result[num];
							game.log(event.indexedData, "获得", `#y断玉`, "效果为：", `#r${info.description}`);
							info.type = type;
							info.subtype = String(num);
							const skillName = createSkill(info);
							game.addVideo("skill", player, ["jlsg_zhuren", [info]]);
							game.broadcast(createSkill, info);
							syncRecord(event.indexedData, skillName, type, info.subtype);
							player.addEquipTrigger(event.indexedData);
						}
					},
					ai_check(player, viewer) {
						return get.attitude(viewer, player) * (player.getHp() + 1);
					},
				},
				6: {
					description: "锁定技，准备阶段或结束阶段，随机获得一项“附灵”强化",
					trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
					getIndex: true,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const { checkEffect, createSkill, syncRecord } = get.info("jlsg_zhuren");
						const result = checkEffect(event.indexedData, jlsg_zhuren_type, "附灵");
						const list = Object.keys(result);
						if (list.length) {
							const num = list[Math.floor(event.getRand() * list.length)];
							const info = result[num];
							game.log(event.indexedData, "获得", `#y附灵`, "效果为：", `#r${info.description}`);
							info.type = jlsg_zhuren_type;
							info.subtype = String(num);
							const skillName = createSkill(info);
							game.addVideo("skill", player, ["jlsg_zhuren", [info]]);
							game.broadcast(createSkill, info);
							syncRecord(event.indexedData, skillName, jlsg_zhuren_type, info.subtype);
							player.addEquipTrigger(event.indexedData);
						}
					},
					ai_check(player, viewer) {
						return get.attitude(viewer, player) * (player.getDamagedHp() + 1);
					},
				},
			},
			//噬主
			shizhu: {
				1: {
					description: "锁定技，当你装备或从装备区失去此牌后，你失去1点体力并减1点体力上限",
					trigger: { player: ["equipAfter", "loseBegin"] },
					getIndex(event, player) {
						if (event.name == "equip") {
							return [event.card];
						}
						const es = player.getCards("e"),
							cards = event.cards.slice();
						let result = [];
						for (const card of cards) {
							if (!es.includes(card)) {
								continue;
							} else if (card.parentNode) {
								if (card.parentNode.classList.contains("equips")) {
									const VEquip = card[card.cardSymbol];
									if (VEquip) {
										result.add(VEquip);
									}
								}
							}
						}
						return result;
					},
					log: false,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const vcard = event.indexedData;
						if (trigger.name == "equip") {
							game.log(event.indexedData, "的附魔效果触发了");
							const num = vcard.storage.jlsg_zhuren[jlsg_zhuren_type][jlsg_zhuren_subtype];
							if (player.isIn()) {
								await player.loseHp(num);
							}
							if (player.isIn()) {
								await player.loseMaxHp(num);
							}
						} else {
							if (vcard.cards?.length) {
								player
									.when({
										player: "loseAfter",
										global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
									})
									.filter((evt, player) => {
										const getl = evt.getl?.(player);
										if (!getl?.es) {
											return false;
										}
										for (const card of getl.es) {
											const loseVcard = getl.vcard_map.get(card);
											if (loseVcard?.name && loseVcard.vcardID == vcard.vcardID) {
												return true;
											}
										}
										return false;
									})
									.then(async (_, trigger, player) => {
										game.log(event.indexedData, "的附魔效果触发了");
										const getl = trigger.getl?.(player);
										if (!getl?.es) {
											return;
										}
										let num = 0;
										for (const card of getl.es) {
											const Vcard = getl.vcard_map.get(card);
											if (Vcard?.name && Vcard.vcardID == vcard.vcardID) {
												num += Vcard.storage?.jlsg_zhuren?.[jlsg_zhuren_type]?.[jlsg_zhuren_subtype] || 0;
											}
										}
										if (num > 0) {
											if (player.isIn()) {
												await player.loseHp(num);
											}
											if (player.isIn()) {
												await player.loseMaxHp(num);
											}
										}
									});
							}
						}
					},
					ai_check(player, viewer) {
						return get.effect(player, { name: "losehp" }, player, viewer) / 10;
					},
				},
				2: {
					description: "锁定技，出牌阶段开始时，你视为对自己使用1张【杀】",
					trigger: { player: "phaseUseBegin" },
					getIndex: true,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						let num = event.indexedData.storage.jlsg_zhuren[jlsg_zhuren_type][jlsg_zhuren_subtype];
						game.log(player, "视为对自己使用", num, "张【杀】");
						while (num-- > 0) {
							if (player.isIn()) {
								await player.useCard({ name: "sha", isCard: true }, player, false);
							}
						}
					},
					ai_check(player, viewer) {
						return get.effect(player, { name: "sha" }, player, viewer) / 10;
					},
				},
				3: {
					description: "锁定技，当你使用【杀】时，你随机弃置1张除此牌外的牌",
					trigger: { player: "useCard" },
					getIndex: true,
					filter(event) {
						return event.card.name == "sha";
					},
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const ignore = event.indexedData;
						const num = ignore.storage.jlsg_zhuren[jlsg_zhuren_type][jlsg_zhuren_subtype];
						game.log(player, "随机弃置", num, "张除", ignore, "外的牌");
						const cards = player.getDiscardableCards(player, "he", card => {
							if (get.position(card) == "e") {
								return card[card.cardSymbol] != ignore;
							}
							return true;
						});
						if (cards.length) {
							await player.discard(cards.randomGets(num));
						}
					},
					ai: {
						effect: {
							player_use(card, player) {
								if (card.name != "sha") {
									return false;
								}
								const storage = get.info("jlsg_zhuren").getInfo(player);
								return [1, -(storage["shizhu"]?.["3"] || 0)];
							},
						},
					},
					ai_check(player, viewer) {
						return get.effect(player, { name: "guohe_copy2" }, player, viewer) / 10;
					},
				},
				4: {
					description: "锁定技，攻击范围+1，手牌上限-1",
					mod: {
						attackRange(player, num) {
							const storage = get.info("jlsg_zhuren").getInfo(player);
							return num + (storage["shizhu"]?.["4"] ?? 0);
						},
						maxHandcard(player, num) {
							const storage = get.info("jlsg_zhuren").getInfo(player);
							return num - (storage["shizhu"]?.["4"] ?? 0);
						},
					},
					ai_check(player, viewer) {
						return get.attitude(viewer, player);
					},
				},
				5: {
					description: "锁定技，准备阶段，你随机将一个与【杀】无关的技能替换为与【杀】有关的技能",
					trigger: { player: "phaseZhunbeiBegin" },
					getIndex: true,
					filter(event, player, triggername, card) {
						const skills = player.getSkills(null, false, false).filter(skill => {
							const info = get.info(skill);
							if (!info || info.charlotte || lib.filter.skillDisabled(skill)) {
								return false;
							}
							return !get.plainText(get.skillInfoTranslation(skill, player)).includes("【杀】");
						});
						return skills.length > 0;
					},
					async content(event, trigger, player) {
						const skills = player.getSkills(null, false, false).filter(skill => {
							const info = get.info(skill);
							if (!info || info.charlotte || lib.filter.skillDisabled(skill)) {
								return false;
							}
							return !get.plainText(get.skillInfoTranslation(skill, player)).includes("【杀】");
						});
						if (!skills.length) {
							return;
						}
						if (!_status.jlsg_luocha_list_hidden?.length) {
							get.info("jlsg_luocha").initList();
						}
						const shaRelatedList = _status.jlsg_luocha_list_hidden.filter(skill => !lib.jlsg.skillDisabled(skill, player));
						if (!shaRelatedList.length) {
							game.log("没有与“杀”有关的技能了");
							return;
						}
						game.log(player, "随机将一个与【杀】无关的技能替换为与【杀】有关的技能");
						await player.changeSkills(shaRelatedList.randomGets(1), skills.randomGets(1)).set("$handle", lib.jlsg.changeSkillsHandle);
					},
					ai_check(player, viewer) {
						return (player.getUseValue("sha") / 10) * get.sgnAttitude(viewer, player);
					},
				},
				6: {
					description: "锁定技，准备阶段或结束阶段。随机获得一项“噬主”强化",
					trigger: { player: ["phaseZhunbeiBegin", "phaseJieshuBegin"] },
					getIndex: true,
					async content(event, trigger, player) {
						const { jlsg_zhuren_type, jlsg_zhuren_subtype } = get.info(event.name);
						const { checkEffect, createSkill, syncRecord } = get.info("jlsg_zhuren");
						const result = checkEffect(event.indexedData, jlsg_zhuren_type, "噬主");
						const list = Object.keys(result);
						if (list.length) {
							const num = list[Math.floor(event.getRand() * list.length)];
							const info = result[num];
							game.log(event.indexedData, "获得", `#y噬主`, "效果为：", `#r${info.description}`);
							info.type = jlsg_zhuren_type;
							info.subtype = String(num);
							const skillName = createSkill(info);
							game.addVideo("skill", player, ["jlsg_zhuren", [info]]);
							game.broadcast(createSkill, info);
							syncRecord(event.indexedData, skillName, jlsg_zhuren_type, info.subtype);
							player.addEquipTrigger(event.indexedData);
						}
					},
					ai_check(player, viewer) {
						return get.attitude(viewer, player) * (player.getHp() + 1);
					},
				},
			},
		},
		ai: {
			order: 20,
			result: {
				player: 1,
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "control");
				},
			},
		},
		group: "jlsg_zhuren_addMark",
		global: "jlsg_zhuren_extraAi",
		subSkill: {
			addMark: {
				trigger: {
					player: "phaseZhunbeiBegin",
					global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				getIndex(event, player) {
					if (event.name == "phaseZhunbei") {
						return 1;
					}
					return game.filterPlayer2(current => {
						const evt = event.getl?.(current);
						if (!evt?.es) {
							return false;
						}
						const lostCards = [];
						evt.es.forEach(card => {
							const vcard = evt.vcard_map.get(card);
							if (vcard?.name && get.subtype(vcard) == "equip1") {
								lostCards.add(vcard);
							}
						});
						return lostCards.length;
					});
				},
				filter(event, player, name, target) {
					return true;
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					await player.addMark("jlsg_zhuren", 1);
				},
			},
			extraAi: {
				charlotte: true,
				mod: {
					aiValue(player, card, num) {
						const storage = card?.storage?.jlsg_zhuren || {};
						const list = { duanyu: 0, fuling: 0, shizhu: 0 };
						for (const type in list) {
							const typeStorage = storage[type];
							if (!typeStorage) {
								continue;
							}
							for (const subtype in typeStorage) {
								list[type] += typeStorage[subtype] || 0;
							}
						}
						const numx = list.duanyu + list.fuling - list.shizhu;
						return num + numx;
					},
					aiUseful(player, card, num) {
						return get.info("jlsg_zhuren_extraAi").mod.aiValue.apply(this, arguments);
					},
				},
			},
		},
	},
	jlsg_qingbei: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: ["roundStart"] },
		async cost(event, trigger, player) {
			const result = await player
				.chooseControl(lib.suit, "cancel2")
				.set("prompt", get.prompt2(event.skill))
				.set("ai", () => {
					return get.event().check >= 0 ? lib.suit[get.event().check] : "cancel2";
				})
				.set(
					"check",
					(function () {
						const storage = player.getStorage("jlsg_qingbei_effect");
						for (let suit of ["diamond", "heart"]) {
							if (!(suit in storage)) {
								return lib.suit.indexOf(suit);
							}
						}
						return 0;
					})()
				)
				.forResult();
			event.result = {
				bool: result?.control && result.control != "cancel2",
				cost_data: result?.control,
			};
		},
		async content(event, trigger, player) {
			player.popup(event.cost_data);
			game.log(player, "选择了", event.cost_data);
			player.addSkill("jlsg_qingbei_effect");
			const storage = player.getStorage("jlsg_qingbei_effect", {});
			storage[event.cost_data] = 2;
			player.setStorage("jlsg_qingbei_effect", storage, true);
		},
		getNum(event, player) {
			const target = event.player,
				card = event.card,
				storage = player.getStorage("jlsg_qingbei_effect", {});
			const suit = get.suit(card);
			if (!(suit in storage)) {
				return -1;
			}
			const historys = target.getHistory("useCard", evt => get.suit(evt.card) == suit);
			return historys.indexOf(event);
		},
		subSkill: {
			effect: {
				audio: "jlsg_qingbei",
				onremove: true,
				mark: true,
				marktext: "擎",
				intro: {
					nocount: true,
					name: "剩余轮数",
					content(storage, player) {
						let str = [];
						for (let suit in storage) {
							str.push(`<li>${get.translation(suit)}：${storage[suit]}`);
						}
						return str.join("<br>");
					},
				},
				trigger: { global: ["useCardAfter", "roundEnd"] },
				filter(event, player) {
					if (event.name == "useCard") {
						let num = get.info("jlsg_qingbei").getNum(event, player);
						return num > -1;
					}
					return true;
				},
				forced: true,
				logTarget(event, player) {
					if (event.name == "useCard") {
						return event.player;
					}
					return null;
				},
				async content(event, trigger, player) {
					if (trigger.name == "useCard") {
						let num = get.info("jlsg_qingbei").getNum(trigger, player);
						await player.draw(2 - Math.min(1, num));
					} else {
						const storage = player.getStorage(event.name, {});
						for (let suit in storage) {
							storage[suit]--;
							if (storage[suit] < 1) {
								delete storage[suit];
							}
						}
						player.setStorage(event.name, storage);
						if (!Object.keys(storage).length) {
							player.removeSkill(event.name);
						} else {
							player.markSkill(event.name);
						}
					}
				},
			},
		},
	},
	jlsg_chongxing: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
		trigger: {
			player: "gainAfter",
			global: ["gameDrawAfter", "loseAsyncAfter"],
		},
		filter(event, player) {
			if (event.name == "gameDraw") {
				return player.countCards("h");
			}
			return event.getg?.(player)?.length;
		},
		async cost(event, trigger, player) {
			if (trigger.name == "gameDraw") {
				event.result = { bool: true };
			} else {
				event.result = await player
					.chooseBool(`###${get.prompt(event.skill)}###获得${get.cnNumber(trigger.getg(player).length)}张临时牌`)
					.set("ai", () => true)
					.forResult();
			}
		},
		async content(event, trigger, player) {
			let num = 0,
				cards = [];
			if (trigger.name == "gameDraw") {
				num = player.countCards();
			} else {
				num = trigger.getg(player).length;
			}
			while (num-- > 0) {
				let card = lib.jlsg.createTempCard(null, undefined, undefined, undefined, true);
				if (card) {
					cards.push(card);
				}
			}
			if (cards.length) {
				await player.gain(cards, "draw2");
			}
		},
	},
	jlsg_liunian: {
		audio: "ext:极略/audio/skill:2",
		mark: true,
		intro: {
			markcount(storage, player) {
				return typeof storage == "number" ? storage : 0;
			},
			mark(dialog, storage, player, event, skill) {
				dialog.addText(`已累计销毁：${typeof storage == "number" ? storage : 0}/3`, false);
				const effect = player.getStorage(`${skill}_effect`, []);
				if (effect?.length) {
					effect.sortBySeat(player);
					dialog.addText(`已偷取${get.translation(effect)}的额定摸牌数`, false);
				}
			},
		},
		onremove: true,
		trigger: {
			global: ["loseAfter", "loseAsyncAfter", "cardsDiscardAfter", "replaceEquipAfter"],
		},
		filter(event, player) {
			let cards;
			if (event.name == "replaceEquip") {
				cards = event.result?.cards || [];
			} else {
				cards = event.getd();
			}
			return cards.some(i => i.classList.contains("jlsg_tempCard-glow") || i.hasGaintag("eternal_zuoyou_manjuan"));
		},
		forced: true,
		popup: false,
		async content(event, trigger, player) {
			let cards;
			if (trigger.name == "replaceEquip") {
				cards = trigger.result?.cards || [];
			} else {
				cards = trigger.getd();
			}
			cards = cards.filter(i => i.classList.contains("jlsg_tempCard-glow") || i.hasGaintag("eternal_zuoyou_manjuan"));
			let num = player.getStorage(event.name, 0);
			num += cards.length;
			player.setStorage(event.name, num, true);
			while (num > 2) {
				num -= 3;
				player.setStorage(event.name, num, true);
				player.markSkill(event.name);
				const loseHp = game.filterPlayer(current => player.hasAllHistory("useSkill", evt => evt.skill == event.name && evt.targets?.includes?.(current)));
				const next = player
					.chooseTarget(`###是否发动【${get.translation(event.name)}】选择一名其他角色？###偷取其一点额定摸牌数，或令其失去一点体力`)
					.set("filterTarget", (_, player, target) => target != player)
					.set("ai", target => {
						const { loseHp, player } = get.event();
						const jlsgAi = lib.jlsg.ai;
						return loseHp.includes(target) ? jlsgAi.aiDamageScore(player, target) : jlsgAi.aiTargetScore(player, target, "disrupt");
					})
					.set("loseHp", loseHp);
				next.set(
					"targetprompt2",
					next.targetprompt2.concat([
						target => {
							const { loseHp, player } = get.event();
							if (target == player) {
								return;
							}
							return loseHp?.includes(target) ? "失去体力" : "偷摸牌数";
						},
					])
				);
				const result = await next.forResult();
				if (result?.bool && result.targets?.length) {
					player.logSkill(event.name, result.targets);
					if (loseHp.includes(result.targets[0])) {
						await result.targets[0].loseHp(1);
					} else {
						game.log(player, "偷取了", result.targets[0], "的1点额定摸牌数");
						player.markAuto(`${event.name}_effect`, result.targets);
						if (!player.hasSkill(`${event.name}_effect`)) {
							player.addSkill(`${event.name}_effect`);
						}
					}
				}
			}
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove: true,
				trigger: { global: "phaseDrawBegin2" },
				filter(event, player) {
					if (event.numFixed || !player.getStorage("jlsg_liunian_effect").length) {
						return false;
					}
					return event.player == player || player.getStorage("jlsg_liunian_effect").includes(event.player);
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const storage = player.getStorage(event.name, []);
					if (trigger.player == player) {
						trigger.num += storage.length;
					} else {
						trigger.num--;
					}
				},
			},
		},
	},
	jlsg_jixu: {
		audio: "ext:极略/audio/skill:2",
		usable: 2,
		trigger: { global: "damageBegin2" },
		filter(event, player) {
			return event.source == player || event.player == player;
		},
		check(event, player) {
			const jlsgAi = lib.jlsg.ai,
				foe = event.name == "damage" ? event.source : event.player;
			return !jlsgAi.aiNeedDefend(player) && (get.attitude(player, foe) < 0 || (player !== foe && get.attitude(player, foe) > 0));
		},
		async content(event, trigger, player) {
			await player.draw(2);
			const sha = { name: "sha", isCard: true };
			if (!player.hasUseTarget(sha, false, false)) {
				return;
			}
			const next = player.chooseUseTarget(`###${get.translation(event.name)}：是否视为使用一张【杀】？###此【杀】结算后可将此伤害转移给所有受到此【杀】伤害的角色`, sha, [1, 2], false, "nodistance");
			let result = await next.forResult();
			if (!result?.bool) {
				return;
			}
			const targets = game
				.filterPlayer(current => {
					return current.hasHistory("damage", evt => {
						if (evt.source != player || !evt.card) {
							return false;
						} else if (evt.getParent(2).name != "useCard" || evt.getParent(3).name != "chooseUseTarget") {
							return false;
						}
						return evt.getParent(3) == next;
					});
				})
				.sortBySeat();
			if (!targets.length) {
				return;
			}
			result = await player
				.chooseBool(`###${get.translation(event.name)}：是否将${trigger.num}点${game.hasNature(trigger) ? get.translation(trigger.nature) : ""}属性伤害转移给这些角色？###${get.translation(targets)}`)
				.set("ai", (event, player) => {
					const { targets } = get.event(),
						trigger = event.getTrigger();
					return targets.every(target => get.attitude(player, target) < 0) && targets.reduce((sum, target) => sum + lib.jlsg.ai.aiDamageScore(player, target, trigger.num, trigger.nature), 0) > 0;
				})
				.set("targets", targets)
				.forResult();
			if (result?.bool) {
				game.log(player, "将", trigger.player == player ? "自己" : trigger.player, `受到的${trigger.num}点${trigger.nature ? get.translation(trigger.nature) : ""}属性伤害转移给了`, targets);
				const { ...args } = trigger;
				delete args.player;
				delete args._triggered;
				if (!_status.emptyEvent) {
					_status.emptyEvent = await game.createEvent("empty", false).setContent(async () => {});
					game.broadcastAll(function (info) {
						_status.emptyEvent = info;
					}, _status.emptyEvent);
				}
				let empty = { ..._status.emptyEvent };
				for (let i in empty) {
					if (empty[i]) {
						delete args[i];
					}
				}
				let refinish = false;
				if (trigger.parent.finished) {
					refinish = true;
					trigger.parent.finished = false;
				}
				for (let i = 0; i < targets.length; i++) {
					const target = targets[i];
					const next = target.damage();
					event.next.remove(next);
					for (let k in args) {
						next[k] = args[k];
					}
					let tarIndex = i + 1;
					let index = trigger.parent.next.indexOf(trigger) + tarIndex;
					trigger.parent.next.splice(index, 0, next);
					if (tarIndex == targets.length && refinish) {
						next.then((resolve, reject) => {
							trigger.parent.finish();
						});
					}
				}
				trigger.cancel();
			}
		},
		ai: {
			threaten: 0.6,
			maixie: true,
			maixie_hp: true,
			maixie_defend: true,
			skillTagFilter(player) {
				return player.countSkill("jlsg_jixu") < 2;
			},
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
	jlsg_guanchao: {
		audio: "ext:极略/audio/skill:2",
		onremove: true,
		mark: true,
		marktext: "潮",
		intro: {
			markcount(storage, player) {
				storage = storage || { increase: true, record: [] };
				return storage.record.at(-1) || 0;
			},
			mark(dialog, storage) {
				storage = storage || { increase: true, record: [] };
				const { increase, record } = storage;
				dialog.add(`当前判断：${increase ? "大" : "小"}于`);
				dialog.add(`当前点数：${record.length ? record.at(-1) : "无"}`);
			},
		},
		mod: {
			aiOrder(player, card, num) {
				if (typeof card.number != "number") {
					return;
				}
				const { increase, record } = player.getStorage("jlsg_guanchao", {
					increase: true,
					record: [],
				});
				if (record.length == 0) {
					return num + 10 * (increase ? 14 - card.number : card.number);
				}
				num = record.at(-1);
				if (increase && card.number > num) {
					return num + 10 * (14 - card.number);
				} else if (!increase && card.number < num) {
					return num + 10 * card.number;
				}
			},
		},
		trigger: { global: "useCardAfter" },
		filter(event, player) {
			let number = get.number(event.card);
			if (typeof number != "number" || isNaN(number)) {
				return false;
			}
			const { increase, record } = player.getStorage("jlsg_guanchao", {
				increase: true,
				record: [],
			});
			if (!increase) {
				return number == 1 || record.every(num => num > number);
			}
			return number == 13 || record.every(num => num < number);
		},
		prompt2(event, trigger, player) {
			let name = get.name(event.card),
				number = get.number(event.card);
			return `获得${[1, 13].includes(number) ? "两" : "一"}张点数随机的【${get.translation(name, "card")}】`;
		},
		frequent: true,
		async content(event, trigger, player) {
			const name = get.name(trigger.card),
				number = get.number(trigger.card),
				cards = [],
				{ createTempCard } = lib.jlsg,
				storage = player.getStorage(event.name, { increase: true, record: [] });
			if (storage.record.length == 0) {
				game.broadcastAll(
					function (player, ind) {
						let bgColor = get.info("jlsg_guanchao").markColor[ind][0],
							text = '<span style="color: ' + get.info("jlsg_guanchao").markColor[ind][1] + '">潮</span>';
						if (player.marks.jlsg_guanchao) {
							player.marks.jlsg_guanchao.firstChild.style.backgroundColor = bgColor;
							player.marks.jlsg_guanchao.firstChild.innerHTML = text;
						}
					},
					player,
					storage.increase ? 0 : 1
				);
			}
			storage.record.add(number);
			let num = [1, 13].includes(number) ? 2 : 1;
			while (num-- > 0) {
				let card = createTempCard(name);
				if (card) {
					cards.add(card);
				}
			}
			if (cards.length) {
				await player.gain(cards, "draw2");
			}
			if ([1, 13].includes(number)) {
				if (!storage.increase && number == 1) {
					storage.increase = true;
					storage.record = [1];
				} else {
					storage.increase = false;
					storage.record = [13];
				}
				game.broadcastAll(
					function (ind) {
						let bgColor = get.info("jlsg_guanchao").markColor[ind][0],
							text = '<span style="color: ' + get.info("jlsg_guanchao").markColor[ind][1] + '">潮</span>';
						if (player.marks.jlsg_guanchao) {
							player.marks.jlsg_guanchao.firstChild.style.backgroundColor = bgColor;
							player.marks.jlsg_guanchao.firstChild.innerHTML = text;
						}
					},
					storage.increase ? 0 : 1
				);
				game.log(player, "将“观潮”的", `#y${storage.increase ? "小" : "大"}于`, "改为", `#y${storage.increase ? "大" : "小"}于`);
			}
			player.setStorage(event.name, storage, true);
		},

		markColor: [
			["rgba(241, 42, 42, 0.75)", "black"],
			["rgba(18, 4, 4, 0.75)", "rgb(200, 200, 200)"],
		],
	},
	jlsg_xunxian: {
		audio: "ext:极略/audio/skill:2",
		trigger: { target: "useCardToTarget" },
		usable: 1,
		filter(event, player) {
			if (get.name(event.card) != "sha" && get.type(event.card) != "trick") {
				return false;
			}
			let number = get.number(event.card);
			if (typeof number != "number" || isNaN(number)) {
				return false;
			}
			return game.hasPlayer(current => !event.targets.includes(current));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###${get.translation(event.skill)}###选择一名非此牌目标角色，你令其交给你一张点数大于或小于此牌点数的牌，否则其代替你成为此牌目标`)
				.set("filterTarget", (_, player, target) => !get.event().targets.includes(target))
				.set("ai", target => {
					const { player, source, card } = get.event(),
						jlsgAi = lib.jlsg.ai;
					return get.effect(target, card, source, player) + jlsgAi.aiCardsValue(target.getCards("he"), player) * 0.1 + jlsgAi.aiTargetScore(player, target, "disrupt") * 0.2;
				})
				.set("source", trigger.player)
				.set("targets", trigger.targets)
				.set("card", trigger.card)
				.forResult();
		},
		async content(event, trigger, player) {
			const [target] = event.targets;
			let result;
			if (target.countCards("he")) {
				const result2 = await player
					.chooseControl("大于", "小于")
					.set("prompt", `###逊贤###选择令${get.translation(target)}交给你点数大于或小于${get.number(trigger.card)}的一张牌`)
					.set("ai", () => {
						const { controls } = get.event();
						const { target, card } = get.event(),
							num = get.number(card, target),
							greater = target.getCards("he", c => get.number(c, target) > num),
							less = target.getCards("he", c => get.number(c, target) < num),
							jlsgAi = lib.jlsg.ai;
						return jlsgAi.aiCardsValue(greater, get.player()) >= jlsgAi.aiCardsValue(less, get.player()) ? controls[0] : controls[1];
					})
					.forResult();
				if (result2?.control && result2.control != "cancel2") {
					result = await target
						.chooseToGive(player, "he", `###${get.translation(player)}对你发动“${get.translation(event.name)}”###请交给其一张点数${result2.control}${get.number(trigger.card)}的牌，否则你代替其成为${get.translation(trigger.card)}的目标`)
						.set("filterCard", (card, player) => {
							const { increase, num } = get.event(),
								number = get.number(card, player);
							if (increase) {
								return number > num;
							}
							return number < num;
						})
						.set("ai", card => {
							const { check } = get.event();
							if (check) {
								return 0;
							}
							return 7 - get.value(card);
						})
						.set(
							"check",
							(function () {
								const { player: source, card } = trigger;
								return get.effect(target, card, source, target) >= 0;
							})()
						)
						.set("increase", result2.control == "大于")
						.set("num", get.number(trigger.card))
						.forResult();
				}
			}
			if (!result?.bool || !result.cards?.length) {
				trigger.getParent().targets.remove(player);
				trigger.getParent().triggeredTargets2.remove(player);
				trigger.getParent().targets.add(target);
				game.log(target, "代替", player, "成为", trigger.card, "的目标");
			}
		},
		ai: {
			maixie_defend: true,
		},
	},
	jlsg_sanchen: {
		audio: "ext:极略/audio/skill:2",
		trigger: { global: "phaseZhunbeiBegin" },
		async cost(event, trigger, player) {
			const target = trigger.player;
			const result = await player
				.chooseBool(get.prompt2(event.skill, target))
				.set("prompt2", `令${get.translation(target)}摸三张牌，然后弃置三张牌，你获得以此法弃置的类别相同且数量最多的牌`)
				.set("ai", (event, player) => {
					const target = event.getTrigger().player;
					const jlsgAi = lib.jlsg.ai;
					return (player !== target && get.attitude(player, target) > 0) || (get.attitude(player, target) < 0 && jlsgAi.aiCardsValue(target.getCards("he"), player) < 4);
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				targets: [trigger.player],
			};
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			await target.draw(3);
			if (!target.countDiscardableCards(target, "he")) {
				return;
			}
			const discardResult = await target
				.chooseToDiscard("he", true, 3)
				.set("complexCard", true)
				.set("ai", card => {
					const { source, player } = get.event();
					const list = ui.selected.cards.map(i => get.type2(i));
					if (!list.includes(get.type2(card))) {
						return 8 - get.value(card);
					}
					return 6 - get.value(card);
				})
				.set("source", player)
				.forResult();
			if (discardResult?.bool && discardResult.cards?.length) {
				const cards = discardResult.cards;
				const typeCount = cards.reduce((list, card) => {
					const type = get.type2(card);
					list[type] ??= 0;
					list[type]++;
					return list;
				}, {});
				const maxNum = Math.max(...Object.values(typeCount));
				const maxTypes = Object.keys(typeCount).filter(item => typeCount[item] == maxNum);
				if (Object.keys(typeCount).length != cards.length && maxTypes.length) {
					await player.gain(cards.filter(card => maxTypes.includes(get.type2(card))).filterInD("d"), "gain2");
				}
				if (Object.keys(typeCount).length == cards.length) {
					const drawResult = await player
						.chooseBool(`是否令${get.translation(target)}摸三张牌？`)
						.set("ai", (event, player) => {
							const [target] = event.targets;
							return lib.jlsg.ai.aiSupportScore(player, target, "draw") > 0;
						})
						.forResult();
					if (drawResult?.bool) {
						game.log(player, "令", target, "摸三张牌");
						await target.draw(3);
					}
				}
			}
		},
		ai: {
			expose: 0.2,
			threaten: 1.5,
		},
	},
	jlsg_pozhu: {
		audio: "ext:极略/audio/skill:2",
		usable: 3,
		enable: "phaseUse",
		filter(event, player) {
			const { filterTarget } = get.info("jlsg_pozhu");
			return player.countDiscardableCards(player, "he", card => get.type2(card) == "trick") > 0 && game.hasPlayer(current => filterTarget(null, player, current));
		},
		position: "he",
		filterCard(card) {
			return get.type(card, "trick") == "trick";
		},
		check(card) {
			return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) + 1;
		},
		filterTarget(card, player, target) {
			return target != player && player.inRange(target);
		},
		async content(event, trigger, player) {
			const target = event.target;
			const targetTricks = target.countCards("h", card => get.type2(card) == "trick"),
				playerTricks = player.countCards("h", card => get.type2(card) == "trick");
			if (targetTricks <= playerTricks) {
				let damage = player.getStorage("jlsg_pozhu_count", 0) + 1;
				player.line(target, "fire");
				await target.damage(damage, player);
				player.addTempSkill("jlsg_pozhu_count", ["phaseBeginStart", "phaseUseEnd", "phaseAfter"]);
				player.setStorage("jlsg_pozhu_count", damage, true);
			} else {
				target.viewHandcards(player);
				await player.gainPlayerCard(target, "h", true, "visible");
			}
		},
		ai: {
			order: 8,
			result: {
				target(player, target) {
					if (get.attitude(player, target) >= 0) {
						return 0;
					}
					const targetTricks = target.countCards("h", card => get.type2(card) == "trick"),
						playerTricks = player.countCards("h", card => get.type2(card) == "trick");
					if (targetTricks <= playerTricks) {
						if (target.hasSkillTag("nodamage")) {
							return 0;
						}
						const damageCount = player.storage.jlsg_pozhu_count || 0;
						if (target.hasSkillTag("filterDamage") && damageCount > 0) {
							return 0;
						}
						return -2;
					} else {
						if (target.hasSkillTag("noh")) {
							return 0;
						}
						return -0.5;
					}
				},
			},
		},
		subSkill: {
			count: {
				charlotte: true,
				silent: true,
				onremove: true,
				marktext: "竹",
				intro: {
					content: "本阶段已造成#次伤害",
				},
			},
		},
	},
	/*
	jlsg_jieyuan: {
		audio: "ext:极略/audio/skill:2",
		trigger: { source: "damageBegin2" },
		filter(event, player) {
			return event.player != player;
		},
		forced: true,
		locked: false,
		async content(event, trigger, player) {
			await player.draw(3);
			if (player.countCards("h")) {
				const result = await player.chooseCardTarget({
					prompt: `${get.translation(event.name)}：选择一张牌和一名角色，将牌置于其武将排上称为“缘”`,
					prompt2: `其回合开始时失去1点体力。若其对你造成伤害，其失去所有“缘”`,
					selectCard: [1, 1],
					filterCard: () => true,
					selectTarget: [1, 1],
					filterTarget: () => true,
					forced: true,
					ai1(card) {
						return 7.5 - get.value(card);
					},
					ai2(target) {
						return get.effect(target, { name: "losehp" }, get.player(), get.player());
					},
				}).forResult();
				if (result?.bool && result.cards?.length && result.targets?.length) {
					const {
						targets: [target],
						cards,
					} = result;
					game.log(player, "将", cards, "置于了", target, "的武将牌上");
					await target.addToExpansion(player, cards, event.name, "give").set("log", false);
				}
			}
		},
		global: "jlsg_jieyuan_effect",
		subSkill: {
			effect: {
				audio: false,
				charlotte: true,
				trigger: {
					player: "phaseBegin",
					source: "damageSource",
				},
				filter(event, player) {
					if (!player.hasExpansions("jlsg_jieyuan")) {
						return false;
					}
					return event.name == "phase" || event.player.hasSkill("jlsg_jieyuan");
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					if (trigger.name == "phase") {
						await player.loseHp(1);
					} else {
						await player.loseToDiscardpile(player.getExpansions("jlsg_jieyuan"));
					}
				},
			},
		},
	},
	jlsg_fenxin: {
		audio: "ext:极略/audio/skill:2",
		usable: 1,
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
		forced: true,
		locked: false,
		async content(event, trigger, player) {
			const result = await player
				.chooseTarget(`###${get.translation(event.name)}:选择一名其他角色，令其弃置所有红色牌###若弃置的牌数不小于剩余黑色牌数，则你对其造成X点真实伤害（X为其体力上限），然后若其未死亡，你失去3点体力`)
				.set("filterTarget", (_, player, target) => {
					return target != player;
				})
				.set("ai", target => {
					const { player } = event;
					const att = get.attitude(player, target);
					if (att > 0) {
						return 0;
					}
					const jlsgAi = lib.jlsg.ai;
					return jlsgAi.aiDamageScore(player, target, target.maxHp) + jlsgAi.aiCardsValue(target.getCards("he"), player) * 0.2 - (player.hp <= 3 ? 3 : 0);
				}).forResult();
			if (result?.bool && result.targets?.length) {
				const [target] = result.targets;
				const red = target.getDiscardableCards(target, "he", { color: "red" });
				let redNum = 0;
				if (red.length) {
					const next = target.discard(red);
					await next;
					redNum = target.getHistory("lose", evt => evt.getParent() == next).map(evt => evt.getl?.(target)?.cards2?.length || 0);
				}
				let blackNum = target.getCards("he", { color: "black" });
				if (redNum >= blackNum) {
					const { jlsg_trueDamageEvent } = get.info(event.name),
						next = target.damage(target.maxHp, player).set("nature", "jlsg_true");
					jlsg_trueDamageEvent(next);
					await next;
				}
			}
		},
		jlsg_trueDamageEvent(event) {
			if (!game.hasNature(event, "jlsg_true")) {
				game.setNature(event, "jlsg_true", true);
			}
			const player = event.source || get.player(),
				target = event.player,
				hookmap = ["damageBegin", "damageBegin1", "damageBegin2", "damageBegin3", "damageBegin4", "damageZero", "damage", "damageSource", "damageEnd", "dyingBefore", "dyingBegin", "dying", "dieBgein", "die"];
			game.broadcastAll(
				function (target, hookmap) {
					_status.jlsg_trueDamage_restore ??= {};
					_status.jlsg_trueDamage_restore[target.playerid] ??= {};
					const map = Object.entries(lib.hook[target.playerid] || {}).filter(i => {
						const [name] = i;
						return name.startsWith(target.playerid + "_");
					});
					for (let info of map) {
						const [name, infox] = info;
						if (hookmap.some(evt => name.endsWith("_" + evt))) {
							_status.jlsg_trueDamage_restore[target.playerid][name] = lib.hook[name];
							delete lib.hook[name];
						}
					}
				},
				target,
				hookmap
			);
			player
				.when({ global: "damageAfter" })
				.filter(evt => evt == event && game.hasNature(evt, "jlsg_true"))
				.then(async (event, trigger, player) => {
					game.broadcastAll(function (target) {
						if (_status.jlsg_trueDamage_restore?.[target.playerid]) {
							Object.assign(lib.hook, _status.jlsg_trueDamage_restore[target.playerid]);
							delete _status.jlsg_trueDamage_restore[target.playerid];
						}
					}, target);
				});
		},
	},
	*/
	jlsg_qingyuan: {
		audio: "ext:极略/audio/skill:2",
		onremove(player, skill) {
			if (
				!game.hasPlayer(current => {
					return current != player && current.hasSkill(skill, null, false, false);
				}, true)
			) {
				for (let current of game.players) {
					current.clearMark(skill);
				}
			}
		},
		intro: {
			content: "mark",
		},
		trigger: {
			global: "roundStart",
		},
		filter(event, player) {
			return game.hasPlayer(current => current != player && !current.hasMark("jlsg_qingyuan"));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(`###${get.prompt(event.skill)}###清除场上所有“轻缘”标记并令一名其他角色获得“轻缘”标记`)
				.set("filterTarget", (_, player, target) => target != player && !target.hasMark("jlsg_qingyuan"))
				.set("ai", target => lib.jlsg.ai.aiTargetScore(get.player(), target, "disrupt") + target.countCards("h") * 0.1)
				.forResult();
		},
		async content(event, trigger, player) {
			await game.doAsyncInOrder(game.players, target => {
				if (target.hasMark("jlsg_qingyuan")) {
					target.clearMark("jlsg_qingyuan");
				}
			});
			const [target] = event.targets;
			target.addMark(event.name);
			player.setStorage("jlsg_qingyuan_gain", [target, 0], true);
		},
		group: ["jlsg_qingyuan_gain", "jlsg_qingyuan_phaseEnd"],
		subSkill: {
			gain: {
				audio: "jlsg_qingyuan",
				trigger: {
					global: ["gainAfter", "loseAsyncAfter"],
				},
				getIndex(event, player) {
					return game.filterPlayer2(current => (event.getg?.(current) ?? []).length);
				},
				filter(event, player, triggername, target) {
					if (!target?.hasMark("jlsg_qingyuan")) {
						return false;
					}
					if (["draw", "gainPlayerCard"].includes(event.getParent().name)) {
						if (event.getParent(2).name == "jlsg_qingyuan_gain") {
							return false;
						}
					}
					return (event.getg?.(target) ?? []).length;
				},
				forced: true,
				locked: false,
				logTarget: (event, player, triggername, target) => target,
				async content(event, trigger, player) {
					const [target] = event.targets;
					await player.draw();
					let num = player.getStorage(event.name, [target, 0])[1];
					if (target.isIn() && player.countCards("h") <= target.countCards("h") && target.countGainableCards(player, "he")) {
						await player.gainPlayerCard(target, "he", true);
						num++;
						player.setStorage(event.name, [target, num], true);
					}
				},
			},
			phaseEnd: {
				audio: "jlsg_qingyuan",
				trigger: {
					global: "phaseEnd",
				},
				filter(event, player) {
					return event.player.hasMark("jlsg_qingyuan") && event.player.isIn();
				},
				async cost(event, trigger, player) {
					let [target, num] = player.getStorage("jlsg_qingyuan_gain", [null, 0]);
					if (trigger.player != target) {
						num = 0;
					}
					num = Math.min(num, 3);
					event.result = await player
						.chooseBool(`###${get.prompt(event.skill, trigger.player)}###移去其“轻缘”标记${num ? `并令其失去${num}点体力` : ""}`)
						.set("ai", (event, player) => {
							const { target, num } = get.event();
							if (num > 0) {
								return get.effect(target, { name: "losehp" }, player, player) > 0;
							}
							return false;
						})
						.set("target", trigger.player)
						.set("num", num)
						.forResult();
					if (event.result?.bool) {
						event.result.targets = [trigger.player];
					}
				},
				async content(event, trigger, player) {
					let [target] = event.targets,
						[, num] = player.getStorage("jlsg_qingyuan_gain", [null, 0]);
					player.setStorage("jlsg_qingyuan_gain", [null, 0], true);
					num = Math.min(num, 3);
					target.clearMark("jlsg_qingyuan");
					if (num > 0) {
						await target.loseHp(num);
					}
				},
			},
		},
	},
	jlsg_chongshen: {
		audio: "ext:极略/audio/skill:2",
		enable: "chooseToUse",
		filter(event, player) {
			return event.filterCard(get.autoViewAs({ name: "tao" }, "unsure"), player, event) && player.countCards("hes", { color: "red" });
		},
		viewAs: {
			name: "tao",
		},
		position: "hes",
		filterCard(card, player) {
			return get.color(card) == "red";
		},
		check(card) {
			return lib.jlsg.ai.aiSelfDiscardScore(card, get.player());
		},
		group: "jlsg_chongshen_give",
		subSkill: {
			give: {
				audio: "jlsg_chongshen",
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					if (event.skill != "jlsg_chongshen") {
						return false;
					} else if (_status.currentPhase == player) {
						return false;
					} else if (!game.hasPlayer(current => current != player)) {
						return false;
					}
					return event.cards.someInD("od");
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseTarget(`###${get.prompt(event.skill)}###将${get.translation(trigger.cards.filterInD("od"))}交给一名其他角色`)
						.set("filterTarget", (_, player, target) => target != player)
						.set("ai", target => {
							const { player, cards } = get.event();
							return lib.jlsg.ai.aiCardsValue(cards, target) * lib.jlsg.ai.aiAttitude(player, target);
						})
						.set("cards", trigger.cards.filterInD("od"))
						.forResult();
				},
				async content(event, trigger, player) {
					const [target] = event.targets,
						cards = trigger.cards.filterInD("od");
					await target.gain(cards, "gain2");
				},
			},
		},
		ai: {
			order(item, player) {
				player = player || get.player();
				return get.order({ name: "tao" }, player) + 0.1;
			},
		},
	},
	jlsg_biluan: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: "phaseEnd",
		},
		filter(event, player) {
			return player.countDiscardableCards(player, "he") > 0;
		},
		check(event, player) {
			return player.countDiscardableCards(player, "he") > (lib.jlsg.ai.aiNeedDefend(player) ? 1 : 0);
		},
		async cost(event, trigger, player) {
			event.result = await player.chooseToDiscard("he", get.prompt2(event.skill)).set("chooseonly", true).forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			player.addTempSkill("jlsg_biluan_effect", { player: "phaseBegin" });
		},
		subSkill: {
			effect: {
				mod: {
					globalTo(from, to, distance) {
						return distance + game.players.length;
					},
				},
				trigger: {
					player: ["damageAfter"],
				},
				forced: true,
				onremove: true,
				filter(event, player) {
					return !player.getStorage("jlsg_biluan_effect", false);
				},
				async content(event, trigger, player) {
					player.setStorage("jlsg_biluan_effect", true, true);
					await player.draw(game.players.length);
				},
			},
		},
	},
	jlsg_lixia: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: "phaseEnd",
		},
		filter(event, player) {
			let ownSkills = player.getSkills(null, false, true).filter(sk => {
				if (sk == "jlsg_lixia") {
					return false;
				}
				return !lib.jlsg.skillDisabled(sk);
			});
			if (!ownSkills.length) {
				return false;
			}
			let skills = event.player.getSkills(null, false, true).filter(sk => {
				return !lib.jlsg.skillDisabled(sk);
			});
			let gain = player.getStorage("jlsg_lixia_gain", []);
			return event.player != player && event.player.isIn() && !event.player.inRange(player) && skills.some(sk => !gain.includes(sk));
		},
		async cost(event, trigger, player) {
			// 描述为“你将一个其他技能交给该角色”，须从士燮自身技能中选择
			let skills = player.getSkills(null, false, true).filter(sk => {
				if (sk == "jlsg_lixia") {
					return false;
				}
				return !lib.jlsg.skillDisabled(sk);
			});
			let result = await player
				.chooseButton([get.prompt2(event.skill), [skills, "skill"]])
				.set("ai", button => lib.jlsg.ai.aiSkillValue(button.link, get.player()))
				.forResult();
			event.result = {
				bool: result.bool,
				cost_data: result?.links || [],
			};
		},
		async content(event, trigger, player) {
			let lose = event.cost_data[0];
			player.removeSkill(lose);
			trigger.player.addSkill(lose);
			const gain = player.getStorage("jlsg_lixia_gain", []);
			let skills = trigger.player.getSkills(null, false, true).filter(sk => {
				if (sk == lose) {
					return false;
				}
				// 描述限定交出“你未获得过的技能”，须排除已记录获得过的技能
				return !lib.jlsg.skillDisabled(sk) && !gain.includes(sk);
			});
			let result = await trigger.player
				.chooseButton([`交给${get.translation(player)}一个技能`, [skills, "skill"]])
				.set("forced", true)
				.set("ai", button => lib.jlsg.ai.aiSkillValue(button.link, get.event().source))
				.set("source", trigger.player)
				.forResult();
			trigger.player.removeSkill(result.links);
			player.addSkill(result.links);
			player.markAuto("jlsg_lixia_gain", result.links);
		},
	},
	jlsg_fenyin: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["useCard"],
		},
		forced: true,
		async content(event, trigger, player) {
			let suit = get.suit(trigger.card, false);
			let his = player.getHistory("useCard").slice(0, -1);
			let bool = !his.length || !his.some(evt => get.suit(evt.card, false) == suit);
			if (bool) {
				let result = await player
					.chooseTarget({
						prompt: "选择一名其他角色对其造成一点伤害",
						filterTarget: lib.filter.notMe,
						ai(target) {
							let player = get.player();
							return lib.jlsg.ai.aiDamageScore(player, target, 1) + lib.jlsg.ai.aiTargetScore(player, target, "attack") * 0.2;
						},
					})
					.forResult();
				if (result.bool) {
					result.targets[0].damage({
						source: player,
					});
				}
			}
			if (his.length) {
				let last = his.at(-1)?.card.suit;
				if (last == suit) {
					await player.chooseToDiscard({
						position: "he",
					});
				} else {
					await player.draw();
				}
			}
		},
	},
	jlsg_junbing: {
		audio: "ext:极略/audio/skill:2",
		enable: "phaseUse",
		filterCard(card, player) {
			return get.name(card, player) == "sha" && lib.filter.cardDiscardable(card, player);
		},
		selectTarget: 1,
		selectCard: 1,
		filterTarget: true,
		lose: false,
		discard: false,
		delay: false,
		usable: 1,
		filter(event, player) {
			return player.countCards("he", card => get.name(card, player) == "sha" && lib.filter.cardDiscardable(card, player));
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			const target = event.targets[0];
			if (!target.hasSkill("jlsg_junbing_effect", null, false, false)) {
				target.addSkill("jlsg_junbing_effect");
			}
			let list = target.getStorage("jlsg_junbing_effect", [0, 0, 0]);
			list[0] += 1;
			list[1] += 1;
			target.setStorage("jlsg_junbing_effect", list, true);
			await target.draw(1);
			if (!["shu", "wu", "qun"].includes(target.group)) {
				await target.draw(2);
			}
		},
		ai: {
			order: 10,
			result: {
				target(player, target) {
					return lib.jlsg.ai.aiTargetScore(player, target, "support") + (["shu", "wu", "qun"].includes(target.group) ? 0 : 2);
				},
			},
		},
		group: ["jlsg_junbing_damage"],
		subSkill: {
			damage: {
				trigger: {
					player: ["damageEnd"],
				},
				filter(event, player) {
					return player.countCards("he", card => get.name(card, player) == "sha" && lib.filter.cardDiscardable(card, player));
				},
				usable: 1,
				async cost(event, trigger, player) {
					event.result = await player
						.chooseCardTarget({
							prompt: "你可以弃置一张【杀】并选择一名角色，令其摸一张牌，使用【杀】的次数上限和攻击范围+1，若目标角色的势力不为蜀、吴、群，你令其额外摸两张牌。",
							filterCard: (card, player) => get.name(card, player) == "sha" && lib.filter.cardDiscardable(card, player),
							ai2(target) {
								const player = get.player();
								return get.attitude(player, target);
							},
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const {
						cards,
						targets: [target],
					} = event;
					await player.discard(cards);
					if (!target.hasSkill("jlsg_junbing_effect", null, false, false)) {
						target.addSkill("jlsg_junbing_effect");
					}
					const list = target.getStorage("jlsg_junbing_effect", [0, 0, 0]);
					list[0] += 1;
					list[1] += 1;
					target.setStorage("jlsg_junbing_effect", list, true);
					await target.draw(1);
					if (!["shu", "wu", "qun"].includes(target.group)) {
						await target.draw(2);
					}
				},
			},
			effect: {
				charlotte: true,
				mark: true,
				marktext: "兵",
				intro: {
					content(note, player, skill) {
						note ??= player.getStorage(skill, [0, 0, 0]);
						return `出杀次数+${note?.[0] || 0},攻击范围+${note?.[1] || 0},摸牌数+${note?.[2] || 0}`;
					},
				},
				trigger: {
					player: ["phaseDrawBegin2"],
				},
				filter(event, player) {
					return !event.numFixed && player.storage?.jlsg_junbing_effect?.[2] > 0;
				},
				forced: true,
				async content(event, trigger, player) {
					const note = player.getStorage(event.name);
					trigger.num += note[2];
				},
				mod: {
					cardUsable(card, player, num) {
						const note = player.getStorage("jlsg_junbing_effect");
						if (note.length) {
							const add = note[0];
							if (get.name(card, false) == "sha") {
								return num + add;
							}
						}
					},
					attackRange(player, num) {
						const note = player.getStorage("jlsg_junbing_effect");
						if (note.length) {
							const add = note[1];
							return num + add;
						}
					},
				},
			},
		},
	},
	jlsg_quji: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["damageEnd"],
		},
		usable: 1,
		filter(event, player) {
			return player.hasDiscardableCards(player, "he", card => get.name(card, player) == "shan") && event.source && event.source != event.player;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt(event.skill, trigger.player),
					prompt2: "你可以弃置一张【闪】并令其回复1点体力，若目标角色的势力不为蜀、吴、群，你令其体力、体力上限、摸牌数中最小的一项属性+1。",
					filterCard: (card, player) => get.name(card, player) == "shan",
					ai(card) {
						if (get.event().att < 0) {
							return 0;
						}
						return lib.jlsg.ai.aiSelfDiscardScore(card, get.player()) + 2;
					},
					chooseonly: true,
					att: get.attitude(player, trigger.player),
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const { cards } = event;
			const target = trigger.player;
			await player.discard(cards);
			await target.recover(1);
			if (!["shu", "wu", "qun"].includes(target.group)) {
				const note = target.getStorage("jlsg_junbing_effect", [0, 0, 0]);
				const list = [note[2] + 2, target.hp, target.maxHp];
				const max = Math.min(...list);
				switch (list.indexOf(max)) {
					case 0:
						note[2] += 1;
						if (!target.hasSkill("jlsg_junbing_effect", null, false, false)) {
							target.addSkill("jlsg_junbing_effect");
						}
						target.setStorage("jlsg_junbing_effect", note, true);
						break;
					case 1:
						target.hp += 1;
						target.update();
						break;
					case 2:
						target.maxHp += 1;
						target.update();
						break;
				}
			}
		},
	},
	jlsg_falu: {
		unique: true,
		init(player) {
			if (!_status.jlsg_falu_skill) {
				const characterList = lib.jlsg.characterList.filter(name => get.character(name, 1) === "qun"),
					list = [];
				for (let name of characterList) {
					list.addArray(get.character(name).skills || []);
				}
				game.broadcastAll(list => {
					_status.jlsg_falu_skill = list;
				}, list);
			}
		},
		mark: true,
		marktext: "篆",
		intro: {
			mark(dialog, storage, player) {
				dialog.addText("储备技能：");
				const skills = player.getStorage("jlsg_falu_skill", []);
				const str = skills.map(sk => get.translation(sk)).join("、");
				dialog.addText(str);
			},
		},
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["enterGame"],
			global: ["phaseBefore"],
		},
		filter(event, player) {
			return event.name != "phase" || game.phaseNumber == 0;
		},
		forced: true,
		async content(event, trigger, player) {
			const skills = player.getStorage("jlsg_falu_skill", []);
			const cb = _status.jlsg_falu_skill.filter(sk => !skills.includes(sk)).randomGets(3);
			game.broadcastAll(cb => {
				_status.jlsg_falu_skill.removeArray(cb);
			}, cb);
			skills.addArray(cb);
			player.setStorage("jlsg_falu_skill", skills, true);
		},
		group: ["jlsg_falu_effect"],
		subSkill: {
			effect: {
				audio: "jlsg_falu",
				trigger: {
					player: ["loseAfter"],
					global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				forced: true,
				filter(event, player) {
					const evt = event.getl(player);
					return evt.hs.length == 1;
				},
				async content(event, trigger, player) {
					const list = player.getStorage("jlsg_falu_note", []).slice();
					const evt = trigger.getl(player);
					const card = evt.hs[0];
					list.push(get.color(card));
					player.setStorage("jlsg_falu_note", list, true);
					if (list.length == 3) {
						player.setStorage("jlsg_falu_note", [], true);
						await player.draw(2);
						const color = list.unique();
						if (color.length == 1) {
							if (color[0] == "red") {
								const skillList = player.getStorage("jlsg_falu_skill", []);
								const { targets } = await player
									.chooseTarget({
										prompt: "令一名角色获得你储备技能中的一个技能",
										filterTarget(card, player, target) {
											const skills = get.event().jlsg_falu_skill;
											return skills.some(sk => !target.hasSkill(sk, null, false, false));
										},
										ai(target) {
											return lib.jlsg.ai.aiTargetScore(get.player(), target, "support");
										},
										forced: true,
									})
									.set("jlsg_falu_skill", skillList)
									.forResult();
								if (targets?.[0]) {
									const target = targets[0];
									const now = skillList.filter(sk => !target.hasSkill(sk, null, false, false));
									const { links: skills } = await player
										.chooseButton({
											forced: true,
											createDialog: [`令${get.translation(target)}获得你储备技能中的一个技能`, [now.map(sk => [sk, `${get.translation(sk)}:${get.skillInfoTranslation(sk)}`]), "textbutton"]],
										})
										.forResult();
									if (skills?.length) {
										await target.addSkills(skills);
										player.unmarkAuto("jlsg_falu_skill", skills);
									}
								}
							} else if (color[0] == "black") {
								const { targets } = await player
									.chooseTarget({
										prompt: "对一名角色造成2点雷电伤害",
										ai(target) {
											return lib.jlsg.ai.aiDamageScore(get.player(), target, 2, "thunder") + lib.jlsg.ai.aiTargetScore(get.player(), target, "attack") * 0.2;
										},
									})
									.forResult();
								if (targets?.[0]) {
									const target = targets[0];
									await target.damage({
										num: 2,
										nature: "thunder",
										source: player,
									});
								}
							}
						} else {
							const skills = player.getStorage("jlsg_falu_skill", []);
							const cb = _status.jlsg_falu_skill.filter(sk => !skills.includes(sk)).randomGets(2);
							skills.addArray(cb);
							player.setStorage("jlsg_falu_skill", skills, true);
						}
					}
				},
			},
		},
	},
	jlsg_zhenyi: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			player: ["damageBegin3"],
		},
		usable: 1,
		filter(event, player) {
			return event.source && event.source != player;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard({
					prompt: `弃置一张手牌防止此伤害，然后若以此法弃置的牌为黑桃，你可以令${get.translation(trigger.source)}失去一个技能，该角色于其下个回合开始时获得之`,
					position: "h",
					filterCard: lib.filter.cardDiscardable,
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			trigger.cancel();
			if (get.suit(event.cards[0]) == "spade") {
				const source = trigger.source;
				const skills = source.getSkills(null, false, true).filter(sk => {
					const info = get.info(sk);
					return info && !info.charlotte && get.skillInfoTranslation(sk).length;
				});
				const { links } = await player
					.chooseButton({
						createDialog: [`令${get.translation(source)}失去一个技能，其下个回合开始时获得之`, [skills.map(sk => [sk, `${get.translation(sk)}:${get.skillInfoTranslation(sk)}`]), "textbutton"]],
						ai(button) {
							const player = get.player();
							const source = get.event().source;
							return lib.jlsg.ai.aiSkillValue(button.link, source);
						},
					})
					.set("source", source)
					.forResult();
				if (links?.length) {
					await source.removeSkills(links);
					const note = source.getStorage("jlsg_zhenyi_note");
					note.add(links[0]);
					source.setStorage("jlsg_zhenyi_note", note, true);
					source.addSkill("jlsg_zhenyi_note");
				}
			}
		},
		subSkill: {
			note: {
				charlotte: true,
				onremove: true,
				audio: "ext:极略/audio/skill:2",
				trigger: {
					player: ["phaseBegin"],
				},
				filter(event, player) {
					return player.getStorage("jlsg_zhenyi_note").length;
				},
				silent: true,
				async content(event, trigger, player) {
					const skills = player.getStorage(event.name, []);
					player.removeSkill(event.name);
					await player.addSkills(skills);
				},
			},
		},
	},
	jlsg_dianhua: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["changeSkillsBefore"],
		},
		usable: 1,
		filter(event, player) {
			return event.addSkill?.length && player.hasDiscardableCards(player, "h", card => get.suit(card) == "heart");
		},
		check(event, player) {
			return player !== event.player && get.attitude(player, event.player) > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseToDiscard({
					prompt: get.prompt2(event.skill),
					position: "h",
					filterCard: card => get.suit(card) == "heart",
					chooseonly: true,
					logSkill: [event.skill, trigger.player],
				})
				.forResult();
		},
		popup: false,
		async content(event, trigger, player) {
			await player.discard({ cards: event.cards });
			const str = trigger.addSkill.map(sk => get.poptip(sk)).join("、");
			const skillList = player.getStorage("jlsg_falu_skill");
			const now = skillList.filter(sk => !trigger.player.hasSkill(sk, null, false, false));
			if (!now.length) {
				game.log("没有", trigger.player, "可获得的技能");
				trigger.player.chat("获得了丨木");
				return;
			}
			const { links, bool } = await player
				.chooseButton({
					selectButton: [1, 3],
					createDialog: [`令${get.translation(trigger.player)}${str}改为获得一至三个储备技能`, [now.map(sk => [sk, `${get.translation(sk)}:${get.skillInfoTranslation(sk)}`]), "textbutton"]],
					forced: true,
				})
				.forResult();
			if (bool && links?.length) {
				trigger.addSkill = links;
			}
		},
		ai: {
			combo: "jlsg_falu",
		},
	},
	jlsg_shiming: {
		audio: "ext:极略/audio/skill:2",
		trigger: {
			global: ["gainAfter", "loseAsyncAfter"],
		},
		usable: 1,
		filter(event, player) {
			return game.hasPlayer(current => {
				if (current == player) {
					return false;
				}
				const cards = event.getg(current);
				return cards?.length && cards.every(card => get.color(card, false) == "black");
			});
		},
		async cost(event, trigger, player) {
			const targets = game.filterPlayer(current => {
				if (current == player) {
					return false;
				}
				const cards = trigger.getg(current);
				return cards?.length && cards.every(card => get.color(card, false) == "black");
			});
			let result;
			if (targets.length > 1) {
				result = await player
					.chooseButtonTarget({
						createDialog: [`###${get.translation(event.skill)}###选择一种牌的处理方式并选择一名获得牌的其他角色，然后令其对自己造成等同于获得牌数的伤害。`, [["自己获得", "置于牌堆顶"], "textbutton"]],
						complexSelect: true,
						selectButton: [1, 1],
						filterButton: lib.filter.all,
						filterTarget(_, player, target) {
							return get.event().info?.some(info => info[0] == target);
						},
						processAI() {
							const result = { bool: false },
								{ player, info } = get.event();
							if (info.some(info => info[1] < 0)) {
								result.bool = true;
								const infox = info.flatMap(info => (info[1] < 0 ? [[info[0], info[2]]] : [])).sort(([a, num1], [b, num2]) => num1 - num2);
								result.targets = [infox[0][0]];
								result.links = [get.event().getRand() < 0.5 ? "自己获得" : "置于牌堆顶"];
							}
							return result;
						},
						info: targets.map(target => {
							return [target, get.attitude(player, target), trigger.getg(target)?.length];
						}),
					})
					.forResult();
				if (result?.bool) {
					result.cost_data = { control: result.links[0] };
				}
			} else {
				const [target] = targets;
				result = await player
					.chooseButton({
						createDialog: [`###${get.translation(event.skill)}###选择一种牌的处理方式，然后令${get.translation(target)}对自己造成等同于获得牌数的伤害。`, [["自己获得", "置于牌堆顶"], "textbutton"]],
						ai(button) {
							return button.link === "自己获得" ? lib.jlsg.ai.aiCardsValue(get.event().cards, get.player()) : 0;
						},
						cards: trigger.getg(target),
					})
					.forResult();
				if (result?.bool) {
					result.targets = targets;
					result.cost_data = { control: result.links[0] };
				}
			}
			event.result = result;
		},
		async content(event, trigger, player) {
			const {
				targets: [target],
				cost_data: { control: choice },
			} = event;
			const cards = trigger.getg(target);
			const num = cards.length;
			if (choice === "自己获得") {
				await player.gain({ cards, source: target, animate: "giveAuto", log: true });
			} else {
				// lose 对象参数只识别 insert_card；insert 仅用于位置参数形式
				await target.lose({ cards, position: ui.cardPile, insert_card: true });
				game.log(player, "将", cards, "置于牌堆顶");
			}
			if (target.isIn()) {
				await target.damage({ num, source: target });
			}
		},
	},
	jlsg_xingbu: {
		audio: "ext:极略/audio/skill:3",
		logAudio(index) {
			if (typeof index == "number") {
				let num;
				switch (index) {
					case 3:
						num = 1;
						break;
					case 2:
					case 1:
						num = 2;
						break;
					default:
						num = 3;
						break;
				}
				return `ext:极略/audio/skill/jlsg_xingbu${String(num)}.mp3`;
			}
			return "ext:极略/audio/skill:3";
		},
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		frequent: true,
		popup: false,
		async content(event, trigger, player) {
			const cards = get.cards(3);
			let redCount = cards.reduce((count, card) => count + (get.color(card, false) === "red" ? 1 : 0), 0);
			player.logSkill(event.name, null, null, null, [redCount]);
			await game.cardsGotoOrdering(cards);
			await player.showCards(cards, get.translation(player) + "发动【星卜】", true, false).set("clearArena", false);
			const result = await player
				.chooseTarget({
					prompt: `${get.translation(event.name)}：选择一名角色获得这些牌`,
					prompt2: `其直到其下回合结束前：${
						{
							0: "无增益效果",
							1: "摸牌数、手牌上限、攻击范围+1",
							2: "摸牌数、手牌上限、攻击范围+2，使用【杀】无次数限制",
							3: "摸牌数、手牌上限、攻击范围+3，使用【杀】无次数限制，【杀】造成伤害+1",
						}[redCount]
					}`,
					ai(target) {
						const { player, redCount, allBlack } = get.event();
						const att = get.attitude(player, target);
						if (att > 0) {
							return (att * (1 + get.event().redCount)) / (1 + target.countCards("h"));
						}
						if (allBlack && player.hasSkill("jlsg_shiming") && !player.countSkill("jlsg_shiming")) {
							return get.damageEffect(target, target, player);
						}
						return 0;
					},
					redCount,
					allBlack: cards.every(card => get.color(card, false) === "black"),
				})
				.forResult();
			if (!result?.bool || !result.targets?.length) {
				await game.cardsGotoPile(cards, "insert");
				game.broadcastAll(() => ui.clear());
				return;
			}
			const [target] = result.targets;
			player.line(target);
			await target.gain(cards, "gain2");
			game.broadcastAll(() => ui.clear());
			if (redCount == 0) {
				game.log(target, "没有获得任何增益效果");
				return;
			}
			target.markAuto("jlsg_xingbu_buff", [redCount]);
			if (!target.hasSkill("jlsg_xingbu_buff")) {
				target.addSkill("jlsg_xingbu_buff");
				target
					.when({ player: "phaseAfter" })
					.filter(evt => evt != trigger.getParent())
					.then(async (event, trigger, player) => {
						target.removeSkill("jlsg_xingbu_buff");
					});
			}
		},
		subSkill: {
			buff: {
				charlotte: true,
				onremove: true,
				mark: true,
				marktext: "卜",
				intro: {
					nocount: true,
					content(storage, player) {
						storage ??= player.getStorage("jlsg_xingbu_buff");
						if (!storage?.length) {
							return "暂无增益";
						}
						const map = storage.reduce((map, num) => {
							map[num] ??= 0;
							map[num]++;
							return map;
						}, {});
						let lines = [];
						if (map[1] || map[2] || map[3]) {
							lines.push(`摸牌数+${(map[1] || 0) + (map[2] || 0) * 2 + (map[3] || 0) * 3}`);
							lines.push(`手牌上限+${(map[1] || 0) + (map[2] || 0) * 2 + (map[3] || 0) * 3}`);
							lines.push(`攻击范围+${(map[1] || 0) + (map[2] || 0) * 2 + (map[3] || 0) * 3}`);
						}
						if (map[2] || map[3]) {
							lines.push(`使用【杀】无次数限制`);
						} else if (map[1]) {
							lines.push(`使用【杀】的次数上限+${map[1]}`);
						}
						if (map[3]) {
							lines.push(`使用【杀】造成的伤害+${map[3]}`);
						}
						return "生效：<br>" + lines.join("<br>");
					},
				},
				mod: {
					maxHandcard(player, num) {
						const records = player.getStorage("jlsg_xingbu_buff");
						if (!records?.length) {
							return num;
						}
						const sum = records.reduce((sum, str) => sum + Number(str), 0);
						return num + sum;
					},
					attackRange(player, num) {
						const records = player.getStorage("jlsg_xingbu_buff");
						if (!records?.length) {
							return num;
						}
						const sum = records.reduce((sum, str) => sum + Number(str), 0);
						return num + sum;
					},
					cardUsable(card, player, num) {
						if (get.name(card, player) !== "sha") {
							return num;
						}
						const records = player.getStorage("jlsg_xingbu_buff");
						if (!records?.length) {
							return num;
						}
						if (records.some(str => [2, 3].includes(Number(str)))) {
							return Infinity;
						}
						const sum = records.reduce((sum, str) => sum + (Number(str) === 1 ? 1 : 0), 0);
						return num + sum;
					},
				},
				trigger: {
					player: ["phaseDrawBegin2"],
					source: ["damageBegin1"],
				},
				filter(event, player) {
					const storage = player.getStorage("jlsg_xingbu_buff", []);
					if (!storage?.length) {
						return false;
					}
					if (event.name == "phaseDraw") {
						return !event.numFixed;
					}
					// 红3档的伤害+1仅针对使用【杀】造成的伤害
					return event.card?.name == "sha" && storage.some(str => Number(str) === 3);
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const storage = player.getStorage(event.name, []);
					const map = storage.reduce((map, num) => {
						map[num] ??= 0;
						map[num]++;
						return map;
					}, {});
					if (trigger.name == "phaseDraw") {
						trigger.num += (map[1] || 0) + (map[2] || 0) * 2 + (map[3] || 0) * 3;
					} else {
						trigger.num += map[3] || 0;
					}
				},
			},
		},
		ai: { threaten: 1.5 },
	},
};

export default skills;
