/* eslint-disable */
// AUTO-GENERATED — do not edit by hand.
// Source: rhune-ttrpg/RULES/moves/.
// Regenerate: node scripts/gen-move-triggers.js
//
// Each entry is a move's opening "when…" trigger, keyed by normalized name
// (lowercase, "&"→"and", non-alphanumerics→spaces). Short passive moves
// (1–2 sentences, no "when") are included with their full text. A trailing
// **roll** is bolded (the risky moves that add to the dice pool), and a
// trailing ellipsis marks a preview that isn't the whole rule.

const TRIGGERS = {
	"advantage disadvantage": "Advantage: roll an extra die and discard the lowest. Disadvantage: roll an extra die and discard the highest. They cancel out — you either have it or you don’t.",
	"aid": "When you help someone who has not yet rolled, the GM picks 1…",
	"burn brightly": "When you have enough XP to Level Up (6 + twice your current level), you may spend 2 XP after any roll to add +1 to that roll (maximum +1 per roll)…",
	"chart a course": "When you wish to travel to a distant place, name or describe your destination. If the route is unclear, tell the GM how you intend to reach it…",
	"clash": "When you fight in melee or close quarters, roll +STR…",
	"convalesce": "When you rest for a few days in safety and comfort, set your HP back to your max and clear all your debilities…",
	"death s door": "When you're dying (0 HP from a killing blow)",
	"defend": "When you take up a defensive stance or jump in to protect others, roll +CON…",
	"defy danger": "When danger looms, the stakes are high, and you do something chancy, check if another move applies…",
	"deploy": "When you send the realm's people into danger or rally them against an attack, roll +Defenses on the community's behalf…",
	"forage": "When you spend a few hours seeking food in the wild, roll +WIS…",
	"have what you need": "When you check to see if you have a specific helpful item or resource, describe a quick flashback of you receiving / prepping it…",
	"keep company": "When you spend a stretch of time together with one or more PCs or NPCs, you can Keep Company…",
	"know things": "When you consult your accumulated knowledge, describe your method / thought process, then roll +INT…",
	"let fly": "When you take an easy shot with a ranged weapon, deal your damage…",
	"level up": "When you have a quiet stretch of time at home and XP ≥ (6 + twice your current level), follow these steps…",
	"make a plan": "When you wish to accomplish some project but aren't sure how to go about it, tell the GM what you hope to achieve…",
	"make camp": "When you settle in to rest in an unsafe area, answer the GM's questions about your campsite…",
	"meet with disaster": "When calamity befalls the realm or panic spreads, reduce Fortunes by 1 (min −1)…",
	"muster": "When you press every able body into the defense of the realm, reduce Fortunes by 1 and roll +Population on the community's behalf…",
	"order followers": "When you direct your follower to do something that would trigger a player move, and they do it, they trigger the move…",
	"outfit": "When you prepare for an expedition in a friendly community…",
	"persuade vs npcs": "When you press or entice an NPC, say what you want them to do (or not do)…",
	"persuade vs pcs": "When you press or entice a PC and they resist, ask their player: \"Could I possibly get you to do this, yes or no?\"…",
	"pull together": "When you set a community to work on improvements, to secure new resources, or to make major repairs, spend whatever the GM says is required (time, materiel, Surplus, etc.), then roll +Population on the community's behalf…",
	"recover": "When you take time to catch your breath and tend to what ails you, expend 1 Preparation and recover HP equal to 4 + Prosperity…",
	"requisition": "When you borrow assets from your realm for an expedition (horses, a plow, tools, etc.), roll +Fortunes…",
	"return triumphant": "When you return home in triumph: having saved your fellows, put down the threat, seized the opportunity, etc.: clear one of the realm's debilities (diminished, lacking, or malcontent)…",
	"seasons change": "When spring bursts forth upon the land… when the hot days of summer settle across the land… when autumn falls and the land is ripe for harvest… when winter grips the land…",
	"seek insight": "When you study a situation or person, looking to the GM for insight, roll +WIS…",
	"strengthen your bond": "When you pay your follower's cost, and you haven't done so recently, they hold +1 Loyalty (max 3)…",
	"struggle as one": "When you Defy Danger as a group, establish the party's approach and each roll +STAT (per Defy Danger)…",
	"trade and barter": "When you wish to acquire or sell a commonly available item, you can…",
};

/** Look up a move's trigger by name (normalized). Returns null if none. */
function triggerFor(name) {
	return TRIGGERS[String(name == null ? '' : name).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim()] || null;
}

module.exports = { TRIGGERS, triggerFor };
