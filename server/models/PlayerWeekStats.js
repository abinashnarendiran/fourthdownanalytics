module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    "PlayerWeekStats",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      playerId: {
        type: DataTypes.UUID,
        allowNull: false,
        foreignKey: true,
      },
      season: { type: DataTypes.INTEGER, allowNull: false },
      week: { type: DataTypes.INTEGER, allowNull: false },
      stats: { type: DataTypes.JSON, allowNull: false },
      source: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "sleeper",
        set(value) {
          const normalized =
            value === undefined || value === null
              ? "sleeper"
              : String(value).trim().toLowerCase() || "sleeper";
          this.setDataValue("source", normalized);
        },
      },
    },
    {
      timestamps: true,
      indexes: [
        {
          name: "uniq_player_week_stats_source",
          unique: true,
          fields: ["playerId", "season", "week", "source"],
        },
      ],
    },
  );
