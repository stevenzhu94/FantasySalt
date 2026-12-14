import { createContext, useContext } from "react";

/** True while the league on screen came from Yahoo, so its pages and share cards credit Yahoo. */
export const YahooDataContext = createContext(false);
export const useYahooData = () => useContext(YahooDataContext);

export const YAHOO_ATTRIBUTION = "Fantasy data provided by Yahoo Fantasy";
const YAHOO_FANTASY_URL = "https://sports.yahoo.com/fantasy/";

/**
 * Yahoo's required credit for its Fantasy API: the official logo plus the line above, linking
 * back to Yahoo Fantasy. Yahoo says to use the logo only as provided (no recoloring or other
 * changes), so the file is shown unchanged and only cropped to the wordmark by the frame around
 * it. Its "fantasy" is black, so it always sits on a white chip, in either theme.
 */
export function YahooAttribution({ link = true }: { link?: boolean }) {
  const logo = (
    <span className="yf-logo">
      <img src={`${import.meta.env.BASE_URL}yahoo-fantasy.svg`} alt="Yahoo Fantasy" />
    </span>
  );
  return (
    <span className="yahoo-attribution">
      {link ? <a href={YAHOO_FANTASY_URL} target="_blank" rel="noopener noreferrer">{logo}</a> : logo}
      <span>{YAHOO_ATTRIBUTION}</span>
    </span>
  );
}
