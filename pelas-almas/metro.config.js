const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// regras/regras.json fica na raiz do repositório (é o arquivo que os celulares baixam) e vai embutido no app.
config.watchFolders = [path.resolve(__dirname, '../regras')];
module.exports = config;
