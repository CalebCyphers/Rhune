// Edit-view embed + component builders.
//
// The sheet's Edit button opens a small editing surface for HP, max HP, XP,
// and debilities. HP, XP, and debility changes are applied as button deltas in
// index.js; max HP changes route through lib/edit_ops.js.

const {
	EmbedBuilder,
	ActionRowBuilder,
	ButtonBuilder,
	ButtonStyle,
} = require('discord.js');

// ---------------------------------------------------------------------------
// Main edit view
// ---------------------------------------------------------------------------

function buildEditView(record) {
	const debils = Array.isArray(record.debilities)
		? record.debilities.filter(Boolean)
		: [];

	const allDebilities = ['Weakened', 'Dazed', 'Miserable'];
	const debilDesc = allDebilities.map(d => `${debils.includes(d) ? '☑' : '☐'} ${d}`).join('\n');

	const editEmbed = new EmbedBuilder()
		.setTitle(`Editing: ${record.name}`)
		.setDescription([
			`**HP:** \`${record.hp ?? '?'}/${record.hp_max ?? '?'}\``,
			`**XP:** \`${record.xp ?? 0}\``,
			`**Debilities:**\n${debilDesc}`,
		].join('\n'))
		.setTimestamp(new Date());

	const hpRow = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:edithp:${record.id}:-`)
				.setLabel('HP −1')
				.setStyle(ButtonStyle.Danger),
			new ButtonBuilder()
				.setCustomId(`rhune:edithp:${record.id}:+`)
				.setLabel('HP +1')
				.setStyle(ButtonStyle.Success),
			new ButtonBuilder()
				.setCustomId(`rhune:editmaxhp:${record.id}:-`)
				.setLabel('Max HP −1')
				.setStyle(ButtonStyle.Danger),
			new ButtonBuilder()
				.setCustomId(`rhune:editmaxhp:${record.id}:+`)
				.setLabel('Max HP +1')
				.setStyle(ButtonStyle.Success),
		);

	const xpRow = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editxp:${record.id}:-`)
				.setLabel('XP −1')
				.setStyle(ButtonStyle.Secondary),
			new ButtonBuilder()
				.setCustomId(`rhune:editxp:${record.id}:+`)
				.setLabel('XP +1')
				.setStyle(ButtonStyle.Secondary),
		);

	const debilRow = new ActionRowBuilder();
	for (const d of allDebilities) {
		const isActive = debils.includes(d);
		debilRow.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editdebil:${record.id}:${d}`)
				.setLabel(`${isActive ? '☑' : '☐'} ${d}`)
				.setStyle(isActive ? ButtonStyle.Danger : ButtonStyle.Secondary),
		);
	}

	const navRow = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:editdone:${record.id}`)
				.setLabel('Done')
				.setStyle(ButtonStyle.Primary),
		);

	return {
		editEmbed,
		editComponents: [hpRow, xpRow, debilRow, navRow],
	};
}

module.exports = {
	buildEditView,
};
