// Character-sheet action buttons.
//
// Shared so the sheet renders identically wherever it's shown (the /char sheet
// command and the edit "Done" step). The sheet leads with assets, so the
// Assets button opens the personal layer (one field per asset, abilities
// listed); the Moves button shows the core move reference (same for everyone).
// The Rules ↗ link button points at the rules site.

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const siteLinks = require('./site_links');

/**
 * Build the action row for a character sheet.
 *
 * @param {object} record  character record
 * @param {object} [opts]
 * @param {boolean} [opts.includeNotes=true]  show the Notes button
 * @returns {ActionRowBuilder}
 */
function buildSheetButtons(record, { includeNotes = true } = {}) {
	const row = new ActionRowBuilder();

	row.addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:assets:${record.id}`)
			.setLabel('Assets')
			.setStyle(ButtonStyle.Primary),
		new ButtonBuilder()
			.setCustomId(`rhune:move:sheet:${record.id}`)
			.setLabel('Moves')
			.setStyle(ButtonStyle.Secondary),
	);

	if (includeNotes) {
		row.addComponents(
			new ButtonBuilder()
				.setCustomId(`rhune:notes:${record.id}`)
				.setLabel('Notes')
				.setStyle(ButtonStyle.Secondary),
		);
	}

	row.addComponents(
		new ButtonBuilder()
			.setCustomId(`rhune:edit:${record.id}`)
			.setLabel('Edit')
			.setStyle(ButtonStyle.Secondary),
	);

	// Rules-site link button (link buttons ignore customId and just open a URL).
	row.addComponents(
		new ButtonBuilder()
			.setLabel('Rules ↗')
			.setStyle(ButtonStyle.Link)
			.setURL(siteLinks.HOW_TO_PLAY_URL),
	);

	return row;
}

module.exports = { buildSheetButtons };
