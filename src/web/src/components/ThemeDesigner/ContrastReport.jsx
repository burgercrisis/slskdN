import React from 'react';
import { Icon } from 'semantic-ui-react';
import { interfaceText } from '../../lib/interfaceLocale';

/** Live WCAG pass/fail list for every required token pair. */
const ContrastReport = ({ report }) => {
  const passing = report.filter((entry) => entry.pass).length;
  const total = report.length;

  return (
    <div className="theme-designer-contrast">
      <div className="theme-designer-contrast-summary" data-testid="theme-designer-contrast-summary">
        <Icon name={passing === total ? 'check circle' : 'warning circle'} />
        {interfaceText("Contrast report: {passing} of {total} pairs pass WCAG AA.", {
          passing,
          total,
        })}
      </div>
      <ul className="theme-designer-contrast-list">
        {report.map((entry) => (
          <li
            className={`theme-designer-contrast-item ${entry.pass ? 'pass' : 'fail'}`}
            data-testid="theme-designer-contrast-item"
            key={entry.label}
          >
            <span className="theme-designer-contrast-name">{interfaceText(entry.label)}</span>
            <span className="theme-designer-contrast-ratio">{entry.ratio.toFixed(2)}:1</span>
            <span className="theme-designer-contrast-badge">
              {entry.pass ? interfaceText("Pass") : interfaceText("Fail")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ContrastReport;