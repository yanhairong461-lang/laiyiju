const liarsdice = require('./liarsdice');
const uno = require('./uno');
const splendor = require('./splendor');

// 插件化卡带注册表：以后每新增一款桌游，只需在此引入并加入 GAMES 对象即可自动支持联机大厅！
const GAMES = {
  liarsdice,
  uno,
  splendor
};

function getGame(gameId) {
  return GAMES[gameId] || null;
}

function getPublicGameList() {
  return Object.values(GAMES).map(g => g.meta);
}

module.exports = {
  GAMES,
  getGame,
  getPublicGameList
};
