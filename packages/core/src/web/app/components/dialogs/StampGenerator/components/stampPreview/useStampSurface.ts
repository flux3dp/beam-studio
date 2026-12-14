import useStampStore from '../../useStampStore';

// Keep Paper.js items out of component props. React's development profiler recursively reads
// changed props, including Paper's handleBounds getter which requires explicit bounds options.
export default function useStampSurface() {
  const shape = useStampStore((s) => s.shape);
  const flipHorizontal = useStampStore((s) => s.state?.flipHorizontal ?? false);
  const sizeRatio = useStampStore((s) => s.sizeRatio);

  return { flipHorizontal, shape, sizeRatio };
}
