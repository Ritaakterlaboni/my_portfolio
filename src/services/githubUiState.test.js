import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  createGitHubProfileStore,
  getSafeGitHubUrl,
  mergeGitHubRepositoriesPage,
  normalizeGitHubProfile,
  normalizeGitHubRepository,
  resolveAboutGitHubStat,
} from './githubUiState.js';

const cachedModules = new Map();

async function loadComponentModule(relativePath) {
  if (cachedModules.has(relativePath)) return cachedModules.get(relativePath);
  const entry = path.resolve(process.cwd(), relativePath);
  const externalPackages = [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-router-dom',
    'lucide-react',
    'react-icons/fa',
    'react-icons/si',
  ];
  const filter = new RegExp(`^(${externalPackages.map((name) => name.replace(/\//g, '\\/')).join('|')})$`);

  const bundled = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'neutral',
    format: 'esm',
    jsx: 'automatic',
    mainFields: ['module', 'main'],
    plugins: [
      {
        name: 'external-file-urls',
        setup(build) {
          build.onResolve({ filter }, (args) => ({
            path: import.meta.resolve(args.path),
            external: true,
          }));
        },
      },
    ],
  });

  const code = bundled.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  const mod = await import(dataUrl);
  cachedModules.set(relativePath, mod);
  return mod;
}

function renderWithRouter(Component, props = {}) {
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/'] },
      React.createElement(Component, props)
    )
  );
}

test('github normalization handles safe URLs, public-only repositories, zero counts, and missing/null profile data', () => {
  assert.equal(getSafeGitHubUrl('javascript:alert(1)'), null);
  assert.equal(getSafeGitHubUrl('http://github.com/user'), null);
  assert.equal(getSafeGitHubUrl('https://user:pass@github.com/a'), null);
  assert.equal(getSafeGitHubUrl('http://demo.example.com', { allowHttp: true }), 'http://demo.example.com/');

  assert.equal(normalizeGitHubProfile(null), null);
  assert.equal(normalizeGitHubProfile({ data: { profile: null } }), null);
  assert.equal(normalizeGitHubProfile({}), null);

  const partialProfile = normalizeGitHubProfile({
    data: {
      profile: {
        username: 'Ritaakterlaboni',
        displayName: null,
        bio: null,
        avatarUrl: 'http://insecure.test/avatar.png',
        profileUrl: null,
        publicRepositoryCount: null,
      },
    },
  });
  assert.deepEqual(partialProfile, {
    username: 'Ritaakterlaboni',
    displayName: 'Ritaakterlaboni',
    avatarUrl: null,
    bio: '',
    publicRepos: null,
    followers: null,
    following: null,
    profileUrl: null,
  });

  const zeroProfile = normalizeGitHubProfile({
    data: {
      profile: {
        username: 'Ritaakterlaboni',
        displayName: 'Rita Akter Laboni',
        avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
        bio: 'Frontend developer',
        publicRepositoryCount: 0,
        profileUrl: 'https://github.com/Ritaakterlaboni',
      },
    },
  });
  assert.equal(zeroProfile.publicRepos, 0);

  assert.equal(normalizeGitHubRepository({ id: 1, name: 'secret', url: 'https://github.com/a/secret', private: true }), null);
  assert.equal(normalizeGitHubRepository({ id: 2, name: 'xss', url: 'javascript:alert(1)', private: false }), null);

  const page1 = mergeGitHubRepositoriesPage([], {
    data: {
      repositories: [
        {
          id: 1,
          name: 'repo-one',
          fullName: 'Ritaakterlaboni/repo-one',
          description: 'First repo',
          url: 'https://github.com/Ritaakterlaboni/repo-one',
          homepage: 'https://repo-one.example.com',
          language: 'JavaScript',
          stars: 4,
          forks: 1,
        },
        {
          id: 2,
          name: 'private-leak',
          url: 'https://github.com/Ritaakterlaboni/private-leak',
          private: true,
        },
      ],
      pagination: { page: 1, limit: 12, sort: 'updated', direction: 'desc', hasNextPage: true },
    },
  });
  assert.equal(page1.repositories.length, 1);
  assert.equal(page1.pagination.hasNextPage, true);

  const page2 = mergeGitHubRepositoriesPage(page1.repositories, {
    data: {
      repositories: [
        {
          id: 1,
          name: 'repo-one',
          url: 'https://github.com/Ritaakterlaboni/repo-one',
          stars: 4,
          forks: 1,
        },
        {
          id: 3,
          name: 'repo-two',
          fullName: 'Ritaakterlaboni/repo-two',
          description: '',
          url: 'https://github.com/Ritaakterlaboni/repo-two',
          homepage: 'javascript:alert(1)',
          language: 'TypeScript',
          stars: 0,
          forks: 0,
        },
      ],
      pagination: { page: 2, limit: 12, sort: 'updated', direction: 'desc', hasNextPage: false },
    },
  });
  assert.equal(page2.repositories.length, 2);
  assert.equal(page2.repositories[1].homepage, null);
  assert.equal(page2.pagination.page, 2);
  assert.equal(page2.pagination.hasNextPage, false);
});

test('About and Hero views render dynamic publicRepos, loading placeholders, and unavailable error states without 73+', async () => {
  const { AboutSectionView } = await loadComponentModule('src/components/AboutSection.jsx');
  const { HeroSectionView } = await loadComponentModule('src/components/HeroSection.jsx');

  assert.deepEqual(resolveAboutGitHubStat({ status: 'loading', profile: null }), { mode: 'loading', count: null });
  assert.deepEqual(resolveAboutGitHubStat({ status: 'error', profile: null }), { mode: 'unavailable', count: null });
  assert.deepEqual(resolveAboutGitHubStat({ status: 'success', profile: { publicRepos: 0 } }), { mode: 'ready', count: 0 });

  for (const [View, props, expectedCount] of [
    [AboutSectionView, { profileState: { status: 'success', profile: { publicRepos: 84, profileUrl: 'https://github.com/Ritaakterlaboni' } } }, '84'],
    [HeroSectionView, { profileState: { status: 'success', profile: { publicRepos: 84, profileUrl: 'https://github.com/Ritaakterlaboni' } } }, '84'],
  ]) {
    const html = renderWithRouter(View, props);
    assert.ok(html.includes(expectedCount));
    assert.ok(html.includes('Public GitHub Repos'));
    assert.equal(html.includes('73+'), false);
  }

  for (const View of [AboutSectionView, HeroSectionView]) {
    const loadingHtml = renderWithRouter(View, { profileState: { status: 'loading', profile: null } });
    assert.ok(loadingHtml.includes('Loading public repository count'));
    assert.ok(loadingHtml.includes('animate-pulse'));
    assert.equal(loadingHtml.includes('73+'), false);

    const errorHtml = renderWithRouter(View, { profileState: { status: 'error', profile: null, error: 'Down' } });
    assert.ok(errorHtml.includes('Unavailable'));
    assert.equal(errorHtml.includes('73+'), false);

    const nullCountHtml = renderWithRouter(View, {
      profileState: { status: 'success', profile: { username: 'Ritaakterlaboni', publicRepos: null } },
    });
    assert.ok(nullCountHtml.includes('Unavailable'));
  }
});

test('GitHub profile store deduplicates loads, avoids duplicate failure storms, and supports explicit retry', async () => {
  let profileCalls = 0;
  let shouldFail = true;

  const store = createGitHubProfileStore({
    async getProfile() {
      profileCalls += 1;
      if (shouldFail) throw new Error('temporary network outage');
      return {
        data: {
          profile: {
            username: 'Ritaakterlaboni',
            displayName: 'Rita Akter Laboni',
            avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
            bio: 'Full-stack engineer',
            publicRepositoryCount: 79,
            profileUrl: 'https://github.com/Ritaakterlaboni',
          },
        },
      };
    },
  });

  await Promise.all([store.load(), store.load()]);
  assert.equal(profileCalls, 1);
  assert.equal(store.getSnapshot().status, 'error');

  shouldFail = false;
  await store.retry();
  assert.equal(profileCalls, 2);
  assert.equal(store.getSnapshot().status, 'success');
  assert.equal(store.getSnapshot().profile.publicRepos, 79);

  await store.load();
  assert.equal(profileCalls, 2);
});

test('GitHubSectionView renders profile info, repo cards with safe links, load more, loading, error, and empty states', async () => {
  const { GitHubSectionView } = await loadComponentModule('src/components/GitHubSection.jsx');

  const populatedHtml = renderWithRouter(GitHubSectionView, {
    profileState: {
      status: 'success',
      profile: {
        username: 'Ritaakterlaboni',
        displayName: 'Rita Akter Laboni',
        avatarUrl: 'https://avatars.githubusercontent.com/u/99?v=4',
        bio: 'MERN Stack Developer building clean interfaces.',
        publicRepos: 79,
        profileUrl: 'https://github.com/Ritaakterlaboni',
      },
      error: '',
    },
    repoState: {
      status: 'success',
      repositories: [
        {
          id: 1,
          name: 'portfolio-ui',
          description: 'Modern React portfolio frontend.',
          url: 'https://github.com/Ritaakterlaboni/portfolio-ui',
          homepage: 'https://portfolio-ui.example.com',
          language: 'JavaScript',
          stars: 12,
          forks: 3,
        },
        {
          id: 2,
          name: 'api-starter',
          description: '',
          url: 'https://github.com/Ritaakterlaboni/api-starter',
          homepage: null,
          language: '',
          stars: 0,
          forks: 0,
        },
      ],
      pagination: { page: 1, limit: 12, sort: 'updated', direction: 'desc', hasNextPage: true },
      error: '',
      isLoadingMore: false,
      loadMoreError: '',
    },
    onLoadMore: () => {},
  });

  assert.ok(populatedHtml.includes('Rita Akter Laboni'));
  assert.ok(populatedHtml.includes('@Ritaakterlaboni'));
  assert.ok(populatedHtml.includes('MERN Stack Developer building clean interfaces.'));
  assert.ok(populatedHtml.includes('79 Public Repositories'));
  assert.ok(populatedHtml.includes('https://avatars.githubusercontent.com/u/99?v=4'));
  assert.ok(populatedHtml.includes('portfolio-ui'));
  assert.ok(populatedHtml.includes('Modern React portfolio frontend.'));
  assert.ok(populatedHtml.includes('JavaScript'));
  assert.ok(populatedHtml.includes('https://portfolio-ui.example.com'));
  assert.ok(populatedHtml.includes('api-starter'));
  assert.ok(populatedHtml.includes('Load more repositories'));

  const targetBlankMatches = populatedHtml.match(/target="_blank"/g) ?? [];
  const safeRelMatches = populatedHtml.match(/rel="noopener noreferrer"/g) ?? [];
  assert.ok(targetBlankMatches.length >= 4);
  assert.equal(safeRelMatches.length, targetBlankMatches.length);

  const loadingHtml = renderWithRouter(GitHubSectionView, {
    profileState: { status: 'loading', profile: null, error: '' },
    repoState: { status: 'loading', repositories: [], pagination: null, error: '' },
  });
  assert.ok(loadingHtml.includes('Loading GitHub profile'));
  assert.ok(loadingHtml.includes('Loading public GitHub repositories'));

  const errorHtml = renderWithRouter(GitHubSectionView, {
    profileState: { status: 'error', profile: null, error: 'Profile unavailable' },
    repoState: { status: 'error', repositories: [], pagination: null, error: 'Rate limit reached' },
    onRetryProfile: () => {},
    onRetryRepos: () => {},
  });
  assert.ok(errorHtml.includes('Profile unavailable'));
  assert.ok(errorHtml.includes('Rate limit reached'));
  assert.ok(errorHtml.includes('>Retry<'));

  const emptyHtml = renderWithRouter(GitHubSectionView, {
    profileState: { status: 'success', profile: null, error: '' },
    repoState: { status: 'success', repositories: [], pagination: { page: 1, limit: 12, hasNextPage: false }, error: '' },
  });
  assert.ok(emptyHtml.includes('No public repositories are available right now.'));
  assert.equal(emptyHtml.includes('Load more repositories'), false);
  assert.equal(emptyHtml.includes('<img'), false);

  const loadMorePendingHtml = renderWithRouter(GitHubSectionView, {
    profileState: { status: 'success', profile: null, error: '' },
    repoState: {
      status: 'success',
      repositories: [
        {
          id: 1,
          name: 'portfolio-ui',
          url: 'https://github.com/Ritaakterlaboni/portfolio-ui',
          stars: 5,
          forks: 1,
        },
      ],
      pagination: { page: 1, limit: 12, hasNextPage: true },
      error: '',
      isLoadingMore: true,
      loadMoreError: 'Temporary rate limit during load more.',
    },
    onLoadMore: () => {},
  });
  assert.ok(loadMorePendingHtml.includes('portfolio-ui'));
  assert.ok(loadMorePendingHtml.includes('Loading more repositories…'));
  assert.ok(loadMorePendingHtml.includes('disabled'));
  assert.ok(loadMorePendingHtml.includes('Temporary rate limit during load more.'));
});

test('no hardcoded 73+ GitHub repository count, direct api.github.com fetch, or token env exists in frontend src', async () => {
  const componentsDir = path.resolve(process.cwd(), 'src', 'components');
  const files = await fs.readdir(componentsDir);
  for (const file of files) {
    if (!file.endsWith('.jsx') && !file.endsWith('.js')) continue;
    const source = await fs.readFile(path.join(componentsDir, file), 'utf8');
    assert.equal(source.includes('73+'), false, `Unexpected hardcoded 73+ found in ${file}`);
  }
  const aboutSource = await fs.readFile(path.join(componentsDir, 'AboutSection.jsx'), 'utf8');
  assert.equal(/\bcount:\s*73\b/.test(aboutSource), false, 'Hardcoded count: 73 must be removed from AboutSection.jsx');

  const githubServiceSource = await fs.readFile(path.resolve(process.cwd(), 'src', 'services', 'githubService.js'), 'utf8');
  assert.equal(githubServiceSource.includes('api.github.com'), false);
  assert.equal(githubServiceSource.includes('GITHUB_TOKEN'), false);
});
