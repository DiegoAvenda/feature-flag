type FlagsLayoutProps = {
  children: React.ReactNode;
  drawer: React.ReactNode;
};

export default function FlagsLayout({ children, drawer }: FlagsLayoutProps) {
  return (
    <>
      {children}
      {drawer}
    </>
  );
}
