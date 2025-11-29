module.exports = {
  content: ["./views/**/*.ejs"],
  theme: {
    extend: {
      colors: {
        brand: "#F5276C",
        paper: "#f4f4f5",
        black: "#000000",
        white: "#ffffff",
      },
      fontFamily: {
        sans: ['"Public Sans"', "sans-serif"],
      },
      boxShadow: {
        utility: "4px 4px 0px 0px #000000",
      },
      borderRadius: {
        DEFAULT: "12px",
        lg: "12px",
        xl: "16px",
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};
