const { EmbedBuilder } = require('discord.js');

function escapeFilterValue(v) {
	return String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * If a string has an odd number of `**` markers, the last is an unclosed bold
 * opener (a cut landed mid-bold). Strip it so Discord doesn't carry the emphasis
 * onto everything that follows in the embed.
 */
function balanceEmphasis(s) {
	const str = String(s);
	const count = (str.match(/\*\*/g) || []).length;
	if (count % 2 === 0) return str;
	const idx = str.lastIndexOf('**');
	return `${str.slice(0, idx)}${str.slice(idx + 2)}`.trimEnd();
}

/**
 * Cut markdown text to a hard limit without leaving an unclosed `**` behind.
 * Use wherever a long, possibly-bold string is truncated for an embed.
 */
function cutMarkdown(text, limit) {
	const str = String(text ?? '');
	if (str.length <= limit) return balanceEmphasis(str);
	return balanceEmphasis(str.slice(0, limit));
}

function rollEmbed({ title, description, fields = [], footer }) {
	const embed = new EmbedBuilder().setTitle(title);
	if (description) embed.setDescription(description);
	if (fields.length) embed.addFields(fields);
	if (footer) embed.setFooter({ text: footer });
	return embed;
}

// ---------------------------------------------------------------------------
// Generic dice expressions (d20, 2d6+1, …) — unchanged numeric reading
// ---------------------------------------------------------------------------

function exprResultEmbed(result) {
	const modeLabel = result.mode && result.mode !== 'normal' ? ` (${result.mode})` : '';

	// Results only — no subtotals or "rolled c" line. The title carries the
	// expression (and any +N modifier) plus the mode; the dice are the point.
	// For a plain 2d6 we also show the sum, so a player can add their stat and
	// read the band (10+ / 7-9 / 6-) without counting dice.
	const diceLine = result.rolls.map((v, i) => {
		const dropped = result.mode !== 'normal' && result.droppedIndex !== null && i === result.droppedIndex;
		return dropped ? `~~${v}~~` : String(v);
	}).join('  ');

	const showSum = result.mode === 'normal' && result.count >= 2;
	const description = showSum
		? `${diceLine}\n\n**${result.subtotal}**${result.modifier ? ` ${result.modifier > 0 ? '+' : '−'} ${Math.abs(result.modifier)} = **${result.total}**` : ''}`
		: diceLine;

	return rollEmbed({
		title: `Roll: ${result.expr}${modeLabel}`,
		description,
	});
}

module.exports = {
	escapeFilterValue,
	balanceEmphasis,
	cutMarkdown,
	exprResultEmbed,
};
