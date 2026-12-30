import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import { FaCheck, FaCopy } from 'react-icons/fa';
import {
  blogRehypePlugins,
  blogRemarkPlugins,
  getMarkdownAnchorProps,
  getMarkdownImageProps,
  safeMarkdownUrlTransform,
} from '../services/blogUiState.js';

function extractNodeText(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (node && typeof node === 'object' && node.props?.children !== undefined) {
    return extractNodeText(node.props.children);
  }
  return '';
}

function CodeBlock({ children }) {
  const [copied, setCopied] = useState(false);
  const codeChild = Array.isArray(children) ? children[0] : children;
  const className = typeof codeChild?.props?.className === 'string' ? codeChild.props.className : '';
  const languageMatch = className.match(/language-([a-z0-9_+-]+)/i);
  const language = languageMatch ? languageMatch[1].toLowerCase() : 'code';

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    const rawCode = extractNodeText(codeChild?.props?.children ?? children).replace(/\n$/, '');
    if (!rawCode || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
    } catch {
      // Clipboard API may be unavailable or denied in restricted contexts.
    }
  };

  return (
    <div className="blog-code-wrapper my-6 overflow-hidden rounded-xl border">
      <div className="blog-code-header flex items-center justify-between gap-3 px-4 py-2 font-mono text-[11px]">
        <span className="uppercase tracking-wider">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Code copied' : `Copy ${language} code snippet`}
          className="blog-code-copy inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors"
        >
          {copied ? (
            <>
              <FaCheck className="text-emerald-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <FaCopy aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre tabIndex={0} className="blog-code-pre overflow-x-auto p-4 font-mono text-[13px] leading-6 outline-none">
        {children}
      </pre>
    </div>
  );
}

const markdownComponents = {
  a({ href, title, children }) {
    const anchorProps = getMarkdownAnchorProps(href);
    if (!anchorProps) return <span>{children}</span>;
    return (
      <a
        {...anchorProps}
        title={typeof title === 'string' && title ? title : undefined}
        className="blog-inline-link underline underline-offset-4 transition-colors"
      >
        {children}
      </a>
    );
  },

  img({ src, alt, title }) {
    const imageProps = getMarkdownImageProps(src, alt);
    if (!imageProps) return null;
    return (
      <img
        {...imageProps}
        title={typeof title === 'string' && title ? title : undefined}
        className="blog-inline-image my-5 h-auto max-w-full rounded-xl border object-contain"
      />
    );
  },

  table({ children }) {
    return (
      <div className="blog-table-wrap my-6 w-full overflow-x-auto rounded-xl border">
        <table className="blog-table w-full border-collapse text-left text-sm">
          {children}
        </table>
      </div>
    );
  },

  pre({ children }) {
    return <CodeBlock>{children}</CodeBlock>;
  },
};

export default function MarkdownArticle({ content }) {
  const markdown = typeof content === 'string' ? content : '';

  return (
    <div className="blog-prose min-w-0">
      <Markdown
        remarkPlugins={blogRemarkPlugins}
        rehypePlugins={blogRehypePlugins}
        urlTransform={safeMarkdownUrlTransform}
        components={markdownComponents}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
