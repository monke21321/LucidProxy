/** Stand-in for next/link in the artifact build: a plain anchor to a #name route. */
import { forwardRef, type AnchorHTMLAttributes } from 'react';
import { hrefFor, navigate } from '../routes';

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string;
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
};

const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { href, prefetch, replace, scroll, onClick, ...rest },
  ref,
) {
  void prefetch;
  void scroll;
  return (
    <a
      ref={ref}
      href={hrefFor(href)}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (replace && !e.defaultPrevented) {
          e.preventDefault();
          navigate(href, { replace: true });
        }
      }}
    />
  );
});

export default Link;
