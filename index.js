require('dotenv').config();

const { 
  Client, 
  GatewayIntentBits, 
  PermissionsBitField, 
  REST, 
  Routes, 
  SlashCommandBuilder 
} = require('discord.js');

const token = process.env.DISCORD_BOT_TOKEN;
const clientId = process.env.CLIENT_ID;

// In-memory storage of ping channels per guild (use persistent storage for production)
const guildPingChannels = new Map();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages
  ],
});

// Define slash commands
const commands = [
  new SlashCommandBuilder()
    .setName('setpingchannel')
    .setDescription('Add a channel to ping on member join')
    .addChannelOption(option =>
      option.setName('channel')
        .setDescription('The channel to ping')
        .setRequired(true)
        .addChannelTypes(0) // 0 = GUILD_TEXT
    )
    .toJSON(),
  new SlashCommandBuilder()
    .setName('removepingchannel')
    .setDescription('Remove a channel from ping on member join')
    .addChannelOption(option =>
      option.setName('channel')
        .setDescription('The channel to remove')
        .setRequired(true)
        .addChannelTypes(0)
    )
    .toJSON(),
  new SlashCommandBuilder()
    .setName('listpingchannels')
    .setDescription('List all configured ping channels')
    .toJSON(),
];

// Register slash commands globally (run on bot start)
const rest = new REST({ version: '10' }).setToken(token);

(async () => {
  try {
    console.log('Started refreshing application (/) commands.');
    await rest.put(
      Routes.applicationCommands(clientId),
      { body: commands },
    );
    console.log('Successfully reloaded application (/) commands.');
  } catch (error) {
    console.error('Failed to register slash commands:', error);
  }
})();

client.on('guildMemberAdd', async (member) => {
  const channels = guildPingChannels.get(member.guild.id);
  if (!channels) return;

  for (const channelId of channels) {
    const channel = member.guild.channels.cache.get(channelId);
    if (channel && channel.isTextBased()) {
      try {
        const message = await channel.send(`<@${member.id}> Welcome!`);
        setTimeout(() => message.delete().catch(() => {}), 5000);
      } catch (error) {
        console.error(`Failed to send ping in channel ${channelId}:`, error);
      }
    }
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (!interaction.guild) return;

  const member = interaction.member;
  if (!member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
    return interaction.reply({ content: 'You need Manage Server permission to use this.', ephemeral: true });
  }

  const guildId = interaction.guild.id;

  if (interaction.commandName === 'setpingchannel') {
    const channel = interaction.options.getChannel('channel');
    if (!channel.isTextBased()) {
      return interaction.reply({ content: 'Please select a valid text channel.', ephemeral: true });
    }

    const channels = guildPingChannels.get(guildId) || [];
    if (channels.includes(channel.id)) {
      return interaction.reply({ content: `${channel} is already configured as a ping channel.`, ephemeral: true });
    }

    channels.push(channel.id);
    guildPingChannels.set(guildId, channels);
    return interaction.reply({ content: `Added ${channel} to ping channels.`, ephemeral: true });
  }

  if (interaction.commandName === 'removepingchannel') {
    const channel = interaction.options.getChannel('channel');
    const channels = guildPingChannels.get(guildId) || [];

    if (!channels.includes(channel.id)) {
      return interaction.reply({ content: `${channel} is not a ping channel.`, ephemeral: true });
    }

    const updated = channels.filter(id => id !== channel.id);
    guildPingChannels.set(guildId, updated);
    return interaction.reply({ content: `${channel} was removed from ping channels.`, ephemeral: true });
  }

  if (interaction.commandName === 'listpingchannels') {
    const channels = guildPingChannels.get(guildId) || [];
    if (channels.length === 0) {
      return interaction.reply({ content: 'No ping channels configured.', ephemeral: true });
    }

    const channelMentions = channels
      .map(id => `<#${id}>`)
      .join(', ');

    return interaction.reply({ content: `Configured ping channels: ${channelMentions}`, ephemeral: true });
  }
});

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.login(token);
