<script module>
  import createDOMPurify from 'dompurify';

  // Keep the viewer's link policy local to this sanitizer.
  const DOMPurify = createDOMPurify(window);

  // Add a hook to make all links open a new window
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    // set all elements owning target to target=_blank
    if ('target' in node) {
      node.setAttribute('target', '_blank');
      // prevent https://www.owasp.org/index.php/Reverse_Tabnabbing
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
</script>

<script>
  import { useResourcePolicy } from '../svelte/resourcePolicy';
  import ns from '../config/css-ns.js';
  import htmlRules from '../lib/htmlRules.js';

  const policy = useResourcePolicy();
  /** @type {{ classes?: { root?: string }, htmlString: string, ruleSet: string }} */
  let { classes = {}, htmlString, ruleSet, ...rest } = $props();
  const attributes = $derived(
    Object.fromEntries(
      Object.entries(rest).filter(
        ([key]) => !['failedImages', 'fallbackImage', 'notifyFailure', 'plugins', 'store', 't'].includes(key),
      ),
    ),
  );

  const rules = $derived(Object.hasOwn(htmlRules, ruleSet) ? htmlRules[ruleSet] : htmlRules.noHtml);
  const suppressImages = $derived(
    policy.requests().allowedOrigins !== undefined || policy.requests().allowInlineImages === false,
  );
  function renderContent(element) {
    // Plain labels, including literal ampersands, need no HTML parsing.
    if (!/<|&(?:#\d+|#x[\da-f]+|[a-z][a-z0-9]+);/i.test(htmlString)) {
      element.textContent = htmlString ?? '';
      return;
    }
    const fragment = DOMPurify.sanitize(htmlString, {
      ...rules,
      ...(suppressImages ? { FORBID_TAGS: ['img'] } : {}),
      RETURN_DOM_FRAGMENT: true,
    });
    element.replaceChildren(fragment);
  }
  const className = $derived([ns('third-party-html'), classes.root].filter(Boolean).join(' '));
</script>

<span class={className} {...attributes} {@attach renderContent}></span>
