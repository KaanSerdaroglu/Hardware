// DigitalJS imports the elkjs layout engine (455 KB compressed) even when told to lay circuits
// out with dagre, which it already includes. The lab uses dagre, so elkjs is swapped for this.
export default class ElkNotIncluded {
  layout(): never {
    throw new Error(
      'elkjs is not included in Hardware Explorer; DigitalJS runs with layoutEngine "dagre"',
    );
  }
}
