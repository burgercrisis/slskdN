const fs = require('fs');
const locales = ['ar','de','es','fr','hi','id','ja','ko','pt-BR','vi','zh-Hans','zh-Hant'];

const newKeys = {
  'Delete wishlist item': 'Delete wishlist item',
  'Edit the search phrase and filter for this search.': 'Edit the search phrase and filter for this search.',
  'Remove this wishlist item and stop tracking future searches.': 'Remove this wishlist item and stop tracking future searches.',
  'Queue all {count} downloadable files in {directory} from {username}; locked files are skipped.': 'Queue all {count} downloadable files in {directory} from {username}; locked files are skipped.',
  'Download folder': 'Download folder',
  'Queue all downloadable files in this folder from this peer; locked files are skipped.': 'Queue all downloadable files in this folder from this peer; locked files are skipped.',
  'slskdN++': 'slskdN++',
  'slskdN and slskd': 'slskdN and slskd',
  'Unpin this panel so it returns to its place in the page.': 'Unpin this panel so it returns to its place in the page.',
  'Pin this panel to the top bar; the rest of the page flows below it.': 'Pin this panel to the top bar; the rest of the page flows below it.',
  'Auto find more files preference': 'Auto find more files preference',
  'Confirm wishlist delete preference': 'Confirm wishlist delete preference',
  'Confirm wishlist deletion': 'Confirm wishlist deletion',
  'With Findings': 'With Findings',
  '{count} of {total}': '{count} of {total}',
  'New (<24h)': 'New (<24h)',
  'When enabled, opening a search automatically runs "Find More Files" for every folder in each result so full folder contents are shown without clicking each time.': 'When enabled, opening a search automatically runs "Find More Files" for every folder in each result so full folder contents are shown without clicking each time.',
  'Auto find more files': 'Auto find more files',
  'Unpin group': 'Unpin group',
  'Pin group': 'Pin group',
  'Retry all failed downloads in this group.': 'Retry all failed downloads in this group.',
  'Retry group': 'Retry group',
  'Cancel all active or queued transfers in this group from the list.': 'Cancel all active or queued transfers in this group from the list.',
  'Cancel group': 'Cancel group',
  'Remove all completed transfers in this group from the list.': 'Remove all completed transfers in this group from the list.',
  'Remove group': 'Remove group',
  'Show aggregate details for this group.': 'Show aggregate details for this group.',
  'Group info': 'Group info',
  'Grouped transfer table. Use the Left and Right Arrow keys to view all columns.': 'Grouped transfer table. Use the Left and Right Arrow keys to view all columns.',
  'Grouped transfers': 'Grouped transfers',
  'Group by peer/folder': 'Group by peer/folder',
  'Collapse all peers': 'Collapse all peers',
  'Expand all peers': 'Expand all peers',
  'Collapse all folders': 'Collapse all folders',
  'Expand all folders': 'Expand all folders',
};

locales.forEach(loc => {
  const file = 'E:/code/SLSKdN++/slskdN/src/web/public/locales/' + loc + '.json';
  const content = JSON.parse(fs.readFileSync(file, 'utf8'));
  Object.keys(newKeys).forEach(key => {
    if (!content[key] || content[key] === '') content[key] = newKeys[key];
  });
  fs.writeFileSync(file, JSON.stringify(content));
  console.log('Updated ' + loc);
});
console.log('Done');