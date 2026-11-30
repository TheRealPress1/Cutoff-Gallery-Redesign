const providers = {
  vercel: {
    label: 'Vercel',
    hostname: 'api.vercel.com',
    path: /^\/v1\/integrations\/deploy\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/?$/,
  },
  cloudflare: {
    label: 'Cloudflare',
    hostname: 'api.cloudflare.com',
    path: /^\/client\/v4\/workers\/builds\/deploy_hooks\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/?$/i,
  },
};

/** The deploy hook is a server secret. Never expose it in errors or responses. */
export function createDeploymentProvider(config = {}, { fetchImpl = fetch } = {}) {
  const id = config.GALLERY_DEPLOY_PROVIDER || 'vercel';
  const provider = Object.hasOwn(providers, id) ? providers[id] : undefined;
  const label = provider?.label || 'Hosting';
  const configured = Boolean(config.GALLERY_DEPLOY_HOOK);

  function hookUrl() {
    if (!provider) throw new Error('Choose a supported deployment provider.');
    let url;
    try { url = new URL(config.GALLERY_DEPLOY_HOOK); } catch { throw new Error(`Invalid ${label} deploy hook configuration.`); }
    if (url.protocol !== 'https:' || url.hostname !== provider.hostname || url.port || url.username || url.password || url.hash || url.search || !provider.path.test(url.pathname)) {
      throw new Error(`Invalid ${label} deploy hook configuration.`);
    }
    return url;
  }

  return {
    id,
    label,
    configured,
    unconfiguredMessage: `The ${label} deployment connection is not configured.`,
    pendingMessage: `This publication is not live yet. Check ${label} if the build is delayed, then retry.`,
    async trigger(snapshot) {
      if (!configured) return { status: 'unconfigured', message: `Content is saved in Git. Configure the ${label} deploy hook before publishing to visitors.` };
      const response = await fetchImpl(hookUrl(), { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`${label} did not accept the deployment request. Retry publication.`);
      let buildId;
      if (id === 'cloudflare') {
        let result;
        try { result = await response.json(); } catch { throw new Error('Cloudflare returned an invalid deployment response.'); }
        if (result.success !== true || typeof result.result?.build_uuid !== 'string' || !result.result.build_uuid) {
          throw new Error('Cloudflare did not confirm a queued build. Retry publication.');
        }
        buildId = result.result.build_uuid;
      }
      // Hooks build the configured source branch. The build reads one immutable
      // content snapshot; these identifiers describe the publication requested,
      // not a claim that this provider pins its content checkout to this revision.
      return {
        status: 'pending',
        message: `${label} is building the latest publication. The previous site remains live until it succeeds.`,
        ...(buildId ? { buildId } : {}),
        ...(snapshot?.state?.publishedVersion ? { requestedVersion: snapshot.state.publishedVersion } : {}),
      };
    },
  };
}
