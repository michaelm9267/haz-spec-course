import React from "react";
import { SEARCH_TIPS } from "../utils/wildcard";

/** A small "Search tips" disclosure listing the wildcards every search box accepts. */
const SearchTips = ({ className = "", scopes }) => (
  <details className={`search-tips ${className}`.trim()}>
    <summary>Search tips</summary>
    <table>
      <tbody>
        {SEARCH_TIPS.map(([op, what, ex]) => (
          <tr key={op}>
            <th scope="row">
              <code>{op}</code>
            </th>
            <td>{what}</td>
            <td>
              <code>{ex}</code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    {scopes?.length > 0 && (
      <>
        <p>
          Search one field: type its name and a colon, e.g. <code>{scopes[0].example}</code>. Put <code>-</code> in front to leave those out.
        </p>
        <table>
          <tbody>
            {scopes.map((sc) => (
              <tr key={sc.key}>
                <th scope="row">
                  <code>{sc.key}:</code>
                  {sc.aliases?.length > 0 && <small> or {sc.aliases.map((a) => `${a}:`).join(" ")}</small>}
                </th>
                <td>{sc.label}</td>
                <td>
                  <code>{sc.example}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    )}
    <p>Words with no wildcard are found as typed. Once you use one, separate words must all appear, in any order.</p>
  </details>
);

export default SearchTips;
