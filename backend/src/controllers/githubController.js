import { GitHubServiceError, githubService } from '../services/githubService.js';

function sendServiceError(error, response) {
  const serviceError = error instanceof GitHubServiceError
    ? error
    : new GitHubServiceError('GITHUB_UNAVAILABLE', 'GitHub data is temporarily unavailable.');

  if (serviceError.code === 'GITHUB_INVALID_QUERY') {
    response.status(400).json({
      success: false,
      error: { code: serviceError.code, message: serviceError.message },
    });
    return;
  }

  if (serviceError.code === 'GITHUB_RATE_LIMITED' && serviceError.retryAfterSeconds) {
    response.set('Retry-After', String(serviceError.retryAfterSeconds));
  }
  const status = serviceError.code === 'GITHUB_TIMEOUT'
    ? 504
    : serviceError.code === 'GITHUB_CONFIGURATION_INVALID'
      ? 500
      : serviceError.code === 'GITHUB_RATE_LIMITED'
        ? 503
        : 502;
  response.status(status).json({
    success: false,
    error: { code: serviceError.code, message: serviceError.message },
  });
}

export function createGitHubController(service = githubService) {
  return {
    async getProfile(_request, response) {
      try {
        const result = await service.getProfile();
        response.status(200).json({
          success: true,
          data: { profile: result.value },
          meta: { cache: result.cache },
        });
      } catch (error) {
        sendServiceError(error, response);
      }
    },
    async getRepositories(request, response) {
      try {
        const result = await service.getRepositories(request.query);
        response.status(200).json({
          success: true,
          data: result.value,
          meta: { cache: result.cache },
        });
      } catch (error) {
        sendServiceError(error, response);
      }
    },
  };
}

const defaultController = createGitHubController();
export const getPublicGitHubProfile = defaultController.getProfile;
export const getPublicGitHubRepositories = defaultController.getRepositories;
