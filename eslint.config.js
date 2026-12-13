import js from '@eslint/js';
import globals from 'globals';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  {
    ignores: [
      'private-client/**',
      'web/**',
      'captures/**',
      'maps/**',
      'state/**',
      'node_modules/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        Bun: 'readonly',
        fetch: 'readonly',
        WebSocket: 'readonly',
        Response: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-constant-condition': ['error', { checkLoops: false }],
      'prefer-const': 'error',
      curly: ['error', 'all'],
      'one-var': ['error', 'never'],
      'id-length': ['error', { min: 2, properties: 'never' }],
      'no-nested-ternary': 'error',
      'no-unneeded-ternary': 'error',
      'no-shadow': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
  {
    /*
     * Authored sources only: keep minifier-style and mechanically misnamed
     * identifiers out. These are the names the backlog called out - `btn` and
     * `cls` for a button and its classes, `prev` for any previous value, and the
     * short forms that make a reader stop and decode a name instead of reading it.
     *
     * Deliberately not applied to `tests/`, where `fn`, `res` and `btn` appear
     * legitimately in worker callbacks and in-page probe strings. `properties` is
     * ignored so a wire field or a third-party option with one of these names
     * stays legal; this is about what we choose to call our own values.
     */
    files: ['src/**/*.ts', 'scripts/**/*.js', 'scripts/**/*.ts'],
    rules: {
      'id-denylist': [
        'error',
        'btn',
        'cls',
        'prev',
        'tmp',
        'temp',
        'val',
        'obj',
        'arr',
        'ev',
        'idx',
        'resp',
        'fn',
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { '@typescript-eslint': tsPlugin },
    rules: {
      'no-undef': 'off', // The strict compiler checks unresolved names in TypeScript.
      'no-unused-vars': 'off',
      'no-shadow': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-expect-error': true },
      ],
      // Type-aware rules (parserOptions.projectService): the ones that catch a
      // real async mistake rather than restating what `strict` already says.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
    },
  },
  {
    // These snippets are inserted into the pinned original client's lexical scope.
    files: [
      'scripts/picker.js',
      'scripts/picker-playlist.js',
      'scripts/picker-ui.js',
      'scripts/picker-catalog.js',
      'scripts/picker-generator.js',
      'scripts/match-details.js',
      'scripts/mobile-standings.js',
      'scripts/host-menu.js',
      'scripts/player-management.js',
      'scripts/lobby.js',
      'scripts/results-export.js',
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        BetterPartyReact: 'readonly',
        useBetterPartyState: 'readonly',
        betterPartyStore: 'readonly',
        updateBetterPartyConfig: 'readonly',
        bpPickerBusy: 'readonly',
        bpHostAction: 'readonly',
        bpCastVote: 'readonly',
        bpSetReady: 'readonly',
        bpStartMatch: 'readonly',
        BpOriginalLobbyPlayer: 'readonly',
        bpLeaveParty: 'readonly',
        CommunityCoursePicker: 'readonly',
        BpNumericSettings: 'readonly',
        BpLobbyOptions: 'readonly',
        BpGuestPlaylist: 'readonly',
        BpGuestStarting: 'readonly',
        BpRecoveryNotice: 'readonly',
        BpManagementNotice: 'readonly',
        BpManageRoster: 'readonly',
        BpUpcomingEditor: 'readonly',
        BpTournament: 'readonly',
        BpCatalogCard: 'readonly',
        BpGeneratorPanel: 'readonly',
        BpCourseThumb: 'readonly',
        useCatalogBrowse: 'readonly',
        courseThumb: 'readonly',
        actionButton: 'readonly',
        statDetail: 'readonly',
        PILL_BUTTON: 'readonly',
        GREEN_BUTTON: 'readonly',
        serializePlaylist: 'readonly',
        parsePlaylistDocument: 'readonly',
        shareableSettings: 'readonly',
        sanitizedSettings: 'readonly',
        parseCourseUrl: 'readonly',
        readSavedPlaylists: 'readonly',
        bpHostAuth: 'readonly',
        bpHostRequest: 'readonly',
        bpResultsCsv: 'readonly',
        bpHistoryJson: 'readonly',
        bpDownloadResults: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'error',
        {
          varsIgnorePattern: '^(CommunityCoursePicker|Bp[A-Z])',
          args: 'none',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
    },
  },

  {
    files: ['scripts/*.ts'],
    languageOptions: { parser: tsParser, globals: globals.browser },
    plugins: { '@typescript-eslint': tsPlugin },
    rules: {
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-shadow': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-expect-error': true },
      ],
    },
  },
  {
    files: ['scripts/bp-ghost-color.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        transportPartyStore: 'readonly',
        bpBallRegistry: 'readonly',
      },
    },
  },
  {
    files: ['scripts/party-replay-scene.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...Object.fromEntries(
          'D h v _ y E T u S f m r x i p b g B c l s a C bpSampleAt bpActiveNodesAt'
            .split(' ')
            .map((name) => [name, 'readonly']),
        ),
      },
    },
  },
  {
    files: ['scripts/replay-page.js', 'scripts/replay-timeline.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/client-bootstrap.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        Yn: 'readonly',
        qn: 'readonly',
        A: 'readonly',
        ar: 'readonly',
        N: 'readonly',
        ur: 'readonly',
        Tc: 'readonly',
        pr: 'readonly',
      },
    },
  },
  {
    files: ['scripts/party-loading.js'],
    languageOptions: {
      globals: { ...globals.browser, partyRouteJsx: 'readonly' },
    },
    rules: {
      'no-unused-vars': [
        'error',
        { varsIgnorePattern: '^PartyLoadingScreen$', args: 'none', caughtErrors: 'none' },
      ],
    },
  },
  {
    files: ['scripts/party-entry.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        partyBallRegistry: 'readonly',
        partyRouteReact: 'readonly',
        partyRouteJsx: 'readonly',
        joinPartyRuntime: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'error',
        {
          varsIgnorePattern: '^(PartyEntry|usePartyAdmission)$',
          args: 'none',
          caughtErrors: 'none',
        },
      ],
    },
  },
  {
    files: ['scripts/party-route.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        partyRouteReact: 'readonly',
        partyRouteJsx: 'readonly',
        partyRouteStore: 'readonly',
        selectPartyRouteState: 'readonly',
        defaultPartyLevel: 'readonly',
        defaultPartySeed: 'readonly',
        loadPartyLevel: 'readonly',
        setPartyMapReady: 'readonly',
        sanitizePartyLevel: 'readonly',
        validatePartyLevel: 'readonly',
        resetPartyRuntime: 'readonly',
        PartyGameRoot: 'readonly',
        PartyEntry: 'readonly',
        usePartyAdmission: 'readonly',
        PartyLoadingScreen: 'readonly',
        usePartyOverlayGuard: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'error',
        { varsIgnorePattern: '^PartyRoute$', args: 'none', caughtErrors: 'none' },
      ],
    },
  },
  {
    // Inserted into the pinned party route's lexical scope, beside the loading
    // screen and the route itself.
    files: ['scripts/party-overlay.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        partyRouteReact: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'error',
        {
          varsIgnorePattern:
            '^(usePartyOverlayGuard|partyBlockingOverlay|partyElementsAround|PARTY_[A-Z_]+)$',
          args: 'none',
          caughtErrors: 'none',
        },
      ],
    },
  },
  {
    files: ['scripts/party-transport.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        transportPartyStore: 'readonly',
        transportGameStore: 'readonly',
        transportSettings: 'readonly',
        transportScene: 'readonly',
        registerTransportSender: 'readonly',
        setTransportIdentity: 'readonly',
        updateTransportParty: 'readonly',
        setTransportFlyCamera: 'readonly',
        setTransportRoster: 'readonly',
        setTransportBoard: 'readonly',
        setTransportFinal: 'readonly',
        removeTransportGhost: 'readonly',
        showTransportCompletion: 'readonly',
        transportGhostHue: 'readonly',
        setTransportError: 'readonly',
        updateTransportGhost: 'readonly',
        transportSceneReadyLevelId: 'readonly',
        receiveTransportHostToken: 'readonly',
        clearTransportHostToken: 'readonly',
        isTransportSpectator: 'readonly',
        bpConnection: 'readonly',
        bpAck: 'readonly',
        bpReceiveVote: 'readonly',
        bpHostNotice: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'error',
        { varsIgnorePattern: '^connectBetterParty$', args: 'none', caughtErrors: 'none' },
      ],
    },
  },
  {
    files: ['scripts/follow-camera.js', 'scripts/follow-controls.js', 'scripts/device-clock.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        followUseFrame: 'readonly',
        followUseThree: 'readonly',
        followReact: 'readonly',
        FollowVector: 'readonly',
        followGhosts: 'readonly',
        followScene: 'readonly',
        followGameStore: 'readonly',
        liveGhost: 'readonly',
        bpWatchLive: 'readonly',
        useBetterPartyState: 'readonly',
        betterPartyStore: 'readonly',
        BetterPartyReact: 'readonly',
        canWatch: 'readonly',
        watchCandidates: 'readonly',
        watchChoice: 'readonly',
        followTarget: 'readonly',
        bpSelectWatchTarget: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^Bp[A-Z]', args: 'none' }],
    },
  },
  {
    files: ['scripts/party-runtime.js'],
    languageOptions: {
      globals: { ...globals.browser, partyRuntimeStore: 'readonly', u: 'readonly' },
    },
  },
];
