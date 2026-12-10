import { Result } from 'effect';
import { remark } from 'remark';
import { validTagPrefix } from '@/domain/catalog.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { bareSemverPattern, compareVersions } from '@/domain/semver.ts';

const markdown = remark().freeze();
const unreleasedHeading = '## [Unreleased]';
const datedReleaseHeading = /^## \[([^\]]+)\] - \d{4}-\d{2}-\d{2}(?: \[YANKED\])?$/;
const unreleasedComparison = /^(https:\/\/[^/?#]+\/[^/?#]+\/[^/?#]+\/compare\/)([^?#]+)\.\.\.HEAD$/;

export function rotateKeepAChangelog(source: string, version: string, utcDate: string) {
	const { children } = markdown.parse(source);
	const headings = children.flatMap(node => {
		if (node.type !== 'heading' || node.depth !== 2) return [];
		const start = node.position?.start.offset, end = node.position?.end.offset;
		return start === undefined || end === undefined
			? []
			: [{ start, end, text: source.slice(start, end).trimEnd() }];
	});
	const [unreleased, previous] = headings;
	if (
		unreleased?.text !== unreleasedHeading
		|| headings.slice(1).some(heading => heading.text === unreleasedHeading)
		|| !previous
	) return Result.fail(precondition('Expected one Unreleased heading followed by a dated release'));
	const priorVersion = previous.text.match(datedReleaseHeading)?.[1];
	if (!priorVersion || !bareSemverPattern.test(priorVersion)) {
		return Result.fail(precondition('Expected a dated release after Unreleased'));
	}

	const definitions = children.filter(node => node.type === 'definition');
	const [comparison, duplicate] = definitions.filter(node => node.identifier === 'unreleased');
	const comparisonStart = comparison?.position?.start.offset, comparisonEnd = comparison?.position?.end.offset;
	const [, compareUrl, priorTag] = comparison?.url.match(unreleasedComparison) ?? [];
	if (
		!comparison || duplicate || comparisonStart === undefined || comparisonEnd === undefined
		|| comparisonStart <= previous.end
		|| !compareUrl || !priorTag?.endsWith(priorVersion)
	) return Result.fail(precondition('Expected one Unreleased comparison link from the latest release tag to HEAD'));
	const tagPrefix = priorTag.slice(0, -priorVersion.length);
	if (!validTagPrefix(tagPrefix) || /\d$/.test(tagPrefix)) {
		return Result.fail(precondition('The Unreleased comparison link has an invalid or ambiguous tag prefix'));
	}

	const releaseLinks = definitions.filter(node => node.identifier === version.toLowerCase());
	const matchingHeadings = headings.filter(heading => heading.text.match(datedReleaseHeading)?.[1] === version);
	if (priorVersion === version) {
		const [releaseLink, duplicateReleaseLink] = releaseLinks;
		const tagUrl = `${compareUrl.slice(0, -'compare/'.length)}releases/tag/${priorTag}`;
		const suffix = `...${priorTag}`;
		const comparedTag = releaseLink?.url.startsWith(compareUrl) && releaseLink.url.endsWith(suffix)
			&& releaseLink.url.length > compareUrl.length + suffix.length;
		return !duplicateReleaseLink && matchingHeadings.length === 1 && (releaseLink?.url === tagUrl || comparedTag)
			? Result.succeed(source)
			: Result.fail(precondition('The prepared release needs one heading and a link to its tag'));
	}
	if (releaseLinks.length || matchingHeadings.length || compareVersions(version, priorVersion) <= 0) {
		return Result.fail(precondition('The changelog already contains this version or a newer release'));
	}
	if (source.slice(unreleased.end, previous.start).trim() === '') {
		return Result.fail(precondition('The Unreleased section has no notes to release'));
	}

	const lineEnding = source.slice(unreleased.end).startsWith('\r\n') ? '\r\n' : '\n';
	const tag = tagPrefix + version;
	const comparisonSource = source.slice(comparisonStart, comparisonEnd);
	if (!comparisonSource.includes(comparison.url)) {
		return Result.fail(precondition('Cannot safely locate the Unreleased comparison URL'));
	}
	const comparisonLines = [
		comparisonSource.replace(comparison.url, () => `${compareUrl}${tag}...HEAD`),
		`[${version}]: ${compareUrl}${priorTag}...${tag}`,
	].join(lineEnding);
	return Result.succeed(
		source.slice(0, unreleased.end) + lineEnding.repeat(2) + `## [${version}] - ${utcDate}`
			+ source.slice(unreleased.end, comparisonStart) + comparisonLines + source.slice(comparisonEnd),
	);
}
