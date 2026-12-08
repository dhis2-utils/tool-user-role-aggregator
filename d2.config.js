/** @type {import('@dhis2/cli-app-scripts').D2Config} */
const config = {
    type: 'app',
    name: 'tool-user-role-aggregator',
    title: 'User Admin Role Aggregator',
    description:
        'Checks which user roles a user administrator can manage, and creates or extends roles for user administrators.',
    author: { name: 'HISP Centre - University of Oslo' },
    minDHIS2Version: '2.41',

    entryPoints: {
        app: './src/App.tsx',
    },

    viteConfigExtensions: './viteConfigExtensions.mts',
}

module.exports = config
